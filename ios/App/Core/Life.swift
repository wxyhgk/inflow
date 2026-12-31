import SwiftUI
import UIKit

/// App 的状态：连接、清单、正在说的话。画面交给 Stage，灵动岛交给 IslandControl。
@MainActor @Observable
final class Life {
    enum Link { case connecting, online, offline }

    private(set) var link = Link.connecting
    private(set) var items: [Item] = [] // 所有年份的全部事情，做到的和没做的
    /// 放进画面的，由形式来挑
    var picked: [Item] { stage.form.pick(items, year: year) }
    private var waiting: [Item] { items.filter { !$0.done }.sorted { $0.id < $1.id } }
    private(set) var holding = false
    private(set) var playing = false
    private(set) var news = 0 // 服务里每有变化加一，附加功能看着它重新读
    private(set) var landed = 0 // 每长成一盏加一，用来触发触感
    private(set) var support: String?
    var notice: String?

    /// 记完之后的界面：一句话，然后退场，只剩画面
    enum Face { case full, closing, quiet }
    private(set) var face = Face.full { didSet { stage.resting = face != .full } }
    private(set) var parting = "" // 退场前的那句短话
    private(set) var kept: Item? // 刚记下的那件，用来找一句诗；离线时没有
    private(set) var hearing = false // 说完了，在等文字
    private(set) var later: Item? // 正在问「后来去做了吗？」
    var saying: Saying? // 听到的，或自己写的，等人决定

    struct Saying: Identifiable {
        let id = UUID()
        var text = ""
        var tone: String?
        var heard = false
    }

    @ObservationIgnored let scenes: Scenes
    @ObservationIgnored let stage: Stage
    private(set) var api = API(base: URL(string: "http://offline.invalid")!) // 连上之前，哪里也不去
    let finder = Finder()
    private(set) var welcome: Welcome? // 要先报名字时，给人看的话
    @ObservationIgnored private var wanted: String?

    struct Welcome: Identifiable {
        let id: URL
        let notice: String
    }
    @ObservationIgnored private let island = IslandControl()
    @ObservationIgnored private let recorder = Recorder()
    @ObservationIgnored private var telling: Task<Void, Never>?
    @ObservationIgnored private var sentence = ""
    @ObservationIgnored private var said = 0
    @ObservationIgnored private var turn = 0
    @ObservationIgnored private var saving = false
    @ObservationIgnored private var listener: Task<Void, Never>?

    var year: Int { Calendar(identifier: .gregorian).component(.year, from: .now) }

    init(form: any Form, theme: any Theme) {
        let file = Bundle.main.url(forResource: "scenes", withExtension: "json")!
        scenes = try! Scenes(json: Data(contentsOf: file))
        stage = Stage(form: form, theme: theme)
        stage.onDone = { [weak self] in
            // 引擎在画一帧的中途收尾，等这一帧画完再改界面状态
            DispatchQueue.main.async { self?.playing = false }
        }
    }

    func lamp(_ item: Item) -> Lamp {
        Lamp(id: item.id, title: item.title, icon: item.scene?.icon ?? scenes.icon(for: item.title), done: item.done)
    }

    private var lamps: [Lamp] { picked.map(lamp) }

    /// 换一种样子
    func change(form id: String) {
        guard stage.form.id != id else { return }
        let next = Forms.make(id)
        stage.change(to: next, next.pick(items, year: year).map(lamp))
    }

    // MARK: 连接

    /// 同一个 Wi-Fi 里有好几台时，等人来选
    var choices: [Finder.Server] { link == .offline && finder.decision == .ask ? finder.found : [] }

    func pick(_ server: Finder.Server) { wanted = server.name }

    /// 忘掉现在这台，重新找
    func searchAgain() {
        if API.Route.now.wider { API.remember(nil) }
        wanted = nil
        notice = nil
        link = .connecting
        wake()
    }

    /// 回到前台时开始连接并监听；连不上就先离线演示，同时一直找，找到后自动切过去。
    func wake() {
        stage.resume()
        listener?.cancel()
        listener = Task {
            while !Task.isCancelled {
                guard let next = await connect() else {
                    if Task.isCancelled { return }
                    goOffline()
                    try? await Task.sleep(for: .seconds(1))
                    continue
                }
                // 离线的那盏灯正在长，等它长完再换成真的清单
                while link == .offline, stage.show != nil || holding {
                    try? await Task.sleep(for: .milliseconds(200))
                    if Task.isCancelled { return }
                }
                api = next
                do {
                    try await reload()
                    askLater()
                    for try await _ in api.changes() {
                        try await Task.sleep(for: .milliseconds(150))
                        try await reload()
                    }
                } catch API.Failure.joinFirst {
                    guard let words = try? await next.welcome(), !Task.isCancelled else { continue }
                    goOffline()
                    welcome = Welcome(id: next.base, notice: words)
                    return // 报上名字，或者重新找，才继续
                } catch {
                    if Task.isCancelled { return }
                    goOffline()
                }
                try? await Task.sleep(for: .seconds(1))
            }
        }
    }

    /// 返回没能加入的原因
    func join(_ name: String) async -> String? {
        do {
            PassBox.keep(try await api.join(name), for: api)
        } catch let API.Failure.refused(message, _) {
            return message
        } catch {
            return "没连上那台 Mac，请再试一次。"
        }
        welcome = nil
        notice = nil
        link = .connecting
        wake()
        return nil
    }

    func decline() {
        guard welcome != nil else { return }
        welcome = nil
        notice = "先看离线演示。想加入时，点右上角重新找。"
    }

    func leave() async {
        do {
            try await api.leave()
            PassBox.keep(nil, for: api)
            searchAgain()
        } catch {
            notice = "没能删掉，请连上那台 Mac 再试一次。"
        }
    }

    private func connect() async -> API? {
        let route = API.Route.now
        for stop in route.stops {
            if let ours = await API.check(stop.url, named: stop.named) { return enter(ours, remember: route.wider) }
            if Task.isCancelled { return nil }
        }
        guard route.wider else { return nil }
        finder.start()
        let server = finder.decision == .connect ? finder.found.first : finder.found.first { $0.name == wanted }
        guard let server, let base = await Finder.address(of: server),
              let ours = await API.check(base, named: false) else { return nil }
        return enter(ours, remember: true)
    }

    private func enter(_ ours: API, remember: Bool) -> API? {
        guard !Task.isCancelled else { return nil }
        finder.stop()
        wanted = nil
        if remember { API.remember(ours.base) }
        PassBox.enter(ours)
        return ours
    }

    func rest() {
        if holding { lift() } // 说着话离开，当作说完了
        listener?.cancel()
        finder.stop()
    }

    private func goOffline() {
        PassBox.close()
        guard link != .offline else { return }
        if link == .connecting {
            items = Samples.items(year: year) + Samples.waiting
            stage.set(lamps)
        }
        link = .offline
    }

    private func reload() async throws {
        let first = link != .online
        let me = first ? try await api.me() : nil
        let all = try await api.items()
        news += 1
        guard !saving else { return } // 自己刚说的那件，等它有了编号再对
        if let me { stage.seed = Picks.seed(me) }
        let known = Set(items.filter(\.done).map(\.id))
        items = all
        link = .online
        // 别处新记下或刚做到的一件，让它自己长。会挤到别人前面的，就直接摆上
        var next = lamps
        if !first, stage.show == nil, !holding, !hearing, let one = picked.last(where: { $0.done && !known.contains($0.id) }).map(lamp) {
            let there = stage.lamps.contains { $0.id == one.id }
            if there || next.last?.id == one.id {
                if there { next = next.map { $0.id == one.id ? stage.lamps.first { $0.id == one.id }! : $0 } } else { next.removeLast() }
                stage.set(next)
                playing = true
                stage.release(one, acts: Timeline.arrived(stage.form))
                landed += 1
                return
            }
        }
        stage.set(next)
    }

    // MARK: 说话

    func press() {
        guard !holding, !hearing, link != .connecting else { return }
        support = nil
        notice = nil
        face = .full
        if link == .offline { return pretend() }

        let start = recorder.start { [weak self] yes in
            self?.notice = yes ? "可以了，按住光球就能说。" : Self.noMicrophone
        }
        switch start {
        case .recording: break
        case .asking: return
        case .denied: return notice = Self.noMicrophone
        case .failed: return notice = "现在录不了音。可以自己写，一样会留下来。"
        }
        holding = true
        stage.hold(length: 1)
        telling = Task {
            while !Task.isCancelled {
                stage.level = max(stage.level, recorder.level)
                if recorder.seconds >= Recorder.longest { return lift() }
                try? await Task.sleep(for: .milliseconds(50))
            }
        }
    }

    private static let noMicrophone = "没有麦克风权限。可以自己写；想用说的，在系统设置里为 inflow 打开麦克风。"

    /// 离线时没有人能听，按住就放一句虚构的话，界面上标着「模拟语音」。
    private func pretend() {
        // 先说树上还没有的，说完一轮再重复
        let told = Set(items.map(\.title))
        sentence = Samples.sentences.first { !told.contains($0) } ?? Samples.sentences[turn % Samples.sentences.count]
        said = 0
        holding = true
        stage.hold(length: sentence.count)
        telling = Task {
            while said < sentence.count {
                try? await Task.sleep(for: .milliseconds(120))
                if Task.isCancelled { return }
                said += 1
                stage.hear(String(sentence.prefix(said)))
            }
        }
    }

    func lift() {
        guard holding else { return }
        holding = false
        telling?.cancel()
        if !sentence.isEmpty {
            let whole = sentence
            sentence = ""
            guard said >= 3 else {
                stage.cancel()
                return notice = Self.tooShort
            }
            stage.hear(whole)
            turn += 1
            return plant(whole)
        }
        stage.cancel()
        let long = recorder.seconds > 0.6
        guard let wav = recorder.stop(), long else { return notice = Self.tooShort }
        hearing = true
        Task {
            defer { hearing = false }
            do {
                let heard = try await api.listen(wav)
                let text = heard.text.trimmingCharacters(in: .whitespacesAndNewlines)
                if text.isEmpty { return notice = "没有听清。可以再说一次，或者自己写。" }
                saying = Saying(text: text, tone: heard.tone?.words, heard: true)
            } catch let API.Failure.refused(message, _) {
                notice = message
            } catch {
                notice = "没连上那台 Mac，这段没有听到。录音没有留下。"
            }
        }
    }

    private static let tooShort = "想说的时候，按住光球，说完再松手。"

    func write() {
        face = .full
        saying = Saying()
    }

    /// 把看过、改过的话记下来
    func keep(_ text: String, done: Bool) {
        let title = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !title.isEmpty else { return }
        support = nil
        notice = nil
        stage.hold(length: title.count)
        stage.hear(title)
        plant(title, done: done, typed: true)
    }

    /// 当场出图标、开始长；保存在后台进行。
    private func plant(_ title: String, done: Bool = true, typed: Bool = false) {
        let icon = scenes.icon(for: title)
        let temporary = -1000 - turn - items.count
        let draft = Item(id: temporary, title: title, note: "", status: done ? "done" : "open", completed_on: done ? "\(year)-12-31" : nil)
        var seconds = 0.0
        if stage.form.pick([draft], year: year).isEmpty {
            stage.cancel() // 这种形式里不放没做的事，就只记下，不演
        } else {
            playing = true
            seconds = stage.release(Lamp(id: temporary, title: title, icon: icon, done: done), acts: Timeline.spoken(stage.form))
            island.grow(icon: icon, seconds: seconds, theme: stage.theme.id)
        }

        if link == .offline {
            items.append(Item(id: temporary, title: title, note: "离线演示，没有保存。", completed_on: "\(year)-12-31"))
            grown(nil, after: seconds, icon: icon, words: "离线演示，没有存下来。")
            return
        }
        saving = true
        Task {
            defer { saving = false }
            do {
                let item = try await api.create(title, done: done)
                stage.rename(temporary, to: item.id)
                items.append(item)
                grown(item, after: seconds, icon: icon, words: done ? "记下了。" : stage.form.ready)
            } catch {
                stage.drop(temporary)
                island.dismiss()
                switch error {
                case let API.Failure.refused(message, true):
                    support = message
                case let API.Failure.refused(message, _):
                    notice = message
                    if typed { saying = Saying(text: title) }
                default:
                    goOffline()
                    notice = "没连上服务，这件事没有存下来。"
                }
            }
        }
    }

    private func grown(_ item: Item?, after seconds: Double, icon: String, words: String = "记下了。") {
        landed += 1
        parting = words
        kept = item
        if !holding, !hearing { face = .closing } // 已经在说下一件，就不打断
        if seconds > 0 || stage.still { island.light(after: seconds, icon: icon) }
    }

    /// 刚记下的那件没做的事，心里有没有一点遗憾
    func regret() {
        guard let item = kept, !item.done else { return }
        Task {
            do {
                let changed = try await api.regret(item.id, level: item.regretted ? 0 : 1)
                items = items.map { $0.id == changed.id ? changed : $0 }
                if kept?.id == changed.id { kept = changed }
            } catch {
                notice = "没连上那台 Mac，这一点没有记下。"
            }
        }
    }

    // MARK: 退场

    /// 好，去过今天
    func goLive() {
        notice = nil
        face = .quiet
    }

    func comeBack() { face = .full }

    // MARK: 后来去做了吗？

    private func askLater() {
        let today = Later.day(Date.now), saved = UserDefaults.standard
        guard later == nil, Later.due(last: saved.string(forKey: "askedOn"), today: today),
              let one = Later.pick(waiting, today: today, day: Calendar.current.ordinality(of: .day, in: .era, for: .now) ?? 0),
              face == .full, !holding, !hearing, !playing, saying == nil else { return }
        saved.set(today, forKey: "askedOn") // 问过就算，不管有没有回答
        later = one
    }

    func notYet() { later = nil }

    func did(_ item: Item) {
        guard !saving else { return }
        later = nil
        saving = true
        Task {
            defer { saving = false }
            do {
                let done = try await api.finish(item.id)
                items = items.filter { $0.id != done.id } + [done]
                playing = true
                let icon = lamp(done).icon
                let seconds = stage.release(lamp(done), acts: Timeline.arrived(stage.form))
                island.grow(icon: icon, seconds: seconds, theme: stage.theme.id)
                grown(done, after: seconds, icon: icon)
            } catch {
                notice = "没连上那台 Mac，这件事还原样留着。"
            }
        }
    }

    func letGo(_ item: Item) {
        later = nil
        Task {
            do { try await api.letGo(item.id) } catch { notice = "没连上那台 Mac，这件事还原样留着。" }
        }
    }
}
