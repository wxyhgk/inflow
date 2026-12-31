import SwiftUI
import UIKit

struct Lamp: Equatable {
    var id: Int
    var title: String
    var icon: String
    var done = true
}

/// 现在是哪种样子、要不要接着动、底色亮不亮、走到了哪。界面看着它换标题、决定停不停、字用什么颜色。
@Observable
final class Signal {
    fileprivate(set) var form: any Form
    fileprivate(set) var running = true
    fileprivate(set) var bright = Bright()
    fileprivate(set) var walk = Walk()

    fileprivate init(form: any Form) { self.form = form }
}

/// 正在上演的一件事。各幕只读写这里和 Stage 上的公共字段，彼此不引用。
final class Show {
    var lamp: Lamp
    /// 从第几幕开始；别处记下的事没有文字可碎，直接从种子落下演起
    let begin: Date
    let cues: [Cue]
    var started = 0

    var words: [Stage.Word]
    var veil = 0.0 // 树退到后面多少
    var grown = 0.0 // 新枝长出了多少
    var open = 0.0 // 新灯打开了多少
    var better: String? // 演到一半时，后台给出了更准的画

    struct Cue {
        let act: any Act
        let from: Double
        let to: Double
    }

    init(lamp: Lamp, acts: [any Act], words: [Stage.Word], begin: Date) {
        self.lamp = lamp
        self.words = words
        self.begin = begin
        var end = 0.0
        cues = acts.enumerated().map { index, act in
            let from = index == 0 ? 0 : max(0, end - act.overlap)
            end = from + act.seconds
            return Cue(act: act, from: from, to: end)
        }
    }

    var seconds: Double { cues.last?.to ?? 0 }
}

/// 引擎：时间、尺寸、时间线，以及没有动静时停下来。具体怎么画在 Forms、Layers 和 Acts 里。
final class Stage {
    struct Word {
        var char: String
        var born: Double
    }

    struct Fade {
        var from: String
        var since: Double
    }

    private static let linger = 7.0 // 最后一次动静之后，再动几秒

    var form: any Form { signal.form }
    var theme: any Theme { didSet { wake() } }
    let signal: Signal
    var seed = 1 // 同一个人长出来的总是同一个样子
    var layers: [any Layer] = Layers.standard
    var still = false { didSet { wake() } }
    var onDone: () -> Void = {}
    var now: () -> Date = { .now } // 检查里换成可以快进的钟

    private(set) var lamps: [Lamp] = []
    private(set) var show: Show?
    private(set) var time = 0.0
    private(set) var air = 0.0 // 海浪、光晕用的钟，停下来之前会慢下来
    private var last: Date?
    private var until = linger

    var words: [Word] = []
    var length = 1
    var holding = false
    var level = 0.0
    var resting = false { didSet { wake() } } // 界面退场，只留画面
    private(set) var awake = 1.0
    private(set) var gather = 0.0
    var sparks: [Spark] = []
    var rings: [Ring] = []
    private(set) var fades: [Int: Fade] = [:]

    private(set) var size = CGSize(width: 1, height: 1)
    private(set) var scale = 1.0 // 画面大约多大
    private(set) var ground = CGPoint.zero
    private(set) var focus = CGPoint.zero
    private(set) var orb = CGPoint.zero
    private(set) var picture = 1.0

    init(form: any Form, theme: any Theme) {
        signal = Signal(form: form)
        self.theme = theme
        form.settle(self)
    }

    /// 换一种形式，事情还是那些
    func change(to next: any Form, _ all: [Lamp]) {
        finish()
        signal.form = next
        fades = [:]
        set(all)
    }

    /// 有动静，接着画一会儿
    func wake(_ seconds: Double = linger) {
        until = max(until, time + (still ? 0.3 : seconds))
        guard !signal.running else { return }
        last = nil
        signal.running = true
    }

    private var busy: Bool {
        show != nil || holding || !words.isEmpty || !sparks.isEmpty || !rings.isEmpty || !fades.isEmpty || level > 0.01 || gather > 0.01
            || abs(awake - (resting ? 0 : 1)) > 0.01 || form.busy(self)
    }

    /// 正在长的那件排在第几
    var showing: Int { lamps.firstIndex { $0.id == show?.lamp.id } ?? lamps.count }
    var root: CGPoint { form.root(self) }

    static func orbSpot(in size: CGSize) -> CGPoint { CGPoint(x: size.width / 2, y: size.height * 0.845) }

    // MARK: 清单与时间线

    /// 换一批灯。正在上演的那一件，等它自己挂上去；画变了的，淡入新的一张。
    func set(_ all: [Lamp]) {
        let old = Dictionary(lamps.map { ($0.id, $0.icon) }, uniquingKeysWith: { $1 })
        for lamp in all {
            if lamp.id == show?.lamp.id {
                show?.better = lamp.icon
            } else if let icon = old[lamp.id], icon != lamp.icon {
                fades[lamp.id] = Fade(from: icon, since: time)
            }
        }
        // 原来就在的（遗憾做到了）留在原地，新的那件等演完再挂
        let rising = show?.lamp.id
        lamps = all.filter { $0.id != rising || old[$0.id] != nil }
        form.settle(self)
        wake()
    }

    func hold(length: Int) {
        finish()
        self.length = max(1, length)
        holding = true
        words = []
        wake()
    }

    func hear(_ text: String) {
        for char in text.dropFirst(words.count) { words.append(Word(char: String(char), born: time)) }
        level = 1
        wake()
    }

    func cancel() {
        holding = false
        words = []
        wake()
    }

    /// 让一件事按给定的几幕长出来，返回一共要演多少秒。
    @discardableResult
    func release(_ lamp: Lamp, acts: [any Act]) -> Double {
        finish()
        holding = false
        let next = Show(lamp: lamp, acts: acts, words: words, begin: now())
        words = []
        show = next
        form.settle(self)
        wake()
        if still || acts.isEmpty { finish() }
        return still ? 0 : next.seconds
    }

    /// 存下之后换成真正的编号
    func rename(_ old: Int, to new: Int) {
        if show?.lamp.id == old { show?.lamp.id = new }
        for i in lamps.indices where lamps[i].id == old { lamps[i].id = new }
        form.settle(self)
    }

    /// 没存成：停下动画，不长这盏灯
    func drop(_ id: Int) {
        if show?.lamp.id == id { finish(keep: false) }
        lamps.removeAll { $0.id == id }
        set(lamps)
    }

    /// 停在结果上。再次按下、或 App 从后台回来时已经过点，也走这里。
    func finish(keep: Bool = true) {
        guard let ended = show else { return }
        let index = showing
        show = nil
        if keep {
            var lamp = ended.lamp
            if let better = ended.better, better != lamp.icon {
                fades[lamp.id] = Fade(from: lamp.icon, since: time)
                lamp.icon = better
            }
            if index < lamps.count { lamps[index] = lamp } else { lamps.append(lamp) }
        }
        form.settle(self)
        wake()
        onDone()
    }

    /// App 回到前台：后台期间画面是停的，已经过点就直接给结果。
    func resume() {
        last = nil
        wake()
        if let show, now().timeIntervalSince(show.begin) > show.seconds { finish() }
    }

    // MARK: 每一帧

    func draw(_ g: GraphicsContext, size: CGSize, date: Date) {
        let dt = min(0.05, max(0, last.map { date.timeIntervalSince($0) } ?? 0))
        last = date
        time += dt
        measure(size)
        if !still { air += dt * (busy ? 1 : unit((until - time) / 1.5)) }
        form.step(self, dt)
        level *= exp(-dt * 5)
        awake += ((resting ? 0 : 1) - awake) * (still ? 1 : 1 - exp(-dt * 5))
        gather += ((holding ? 1 : 0) - gather) * (1 - exp(-dt * 6))

        fades = fades.filter { !still && time - $0.value.since < 0.7 }
        for layer in form.layers + layers { layer.draw(g, self, dt) }
        if let show { play(show, g, dt) }
        drawSparks(g, dt)
        report()
    }

    /// 正在画的时候不能改界面状态，等这一帧画完
    private func report() {
        let (rest, bright, walk) = (!busy && time >= until, form.bright, form.walk)
        guard rest == signal.running || bright != signal.bright || walk != signal.walk else { return }
        DispatchQueue.main.async { [self] in
            if signal.bright != form.bright { signal.bright = form.bright }
            if signal.walk != form.walk { signal.walk = form.walk }
            if !busy, time >= until, signal.running { signal.running = false }
        }
    }

    private func play(_ show: Show, _ g: GraphicsContext, _ dt: Double) {
        let t = now().timeIntervalSince(show.begin)
        for (index, cue) in show.cues.enumerated() where t >= cue.from {
            if index >= show.started {
                show.started = index + 1
                cue.act.start(self, show)
            }
            if t < cue.to { cue.act.draw(g, self, show, unit((t - cue.from) / cue.act.seconds), dt) }
        }
        if t >= show.seconds { finish() }
    }

    private func measure(_ size: CGSize) {
        guard size != self.size else { return }
        self.size = size
        scale = min(size.width * 0.92, size.height * 0.5)
        ground = CGPoint(x: size.width / 2, y: size.height * 0.74)
        focus = CGPoint(x: ground.x, y: ground.y - scale * 0.6)
        orb = Self.orbSpot(in: size)
        picture = min(size.height * 0.46, size.width * 0.68)
    }

    func lamp(near point: CGPoint) -> (lamp: Lamp, spot: Spot)? {
        guard show == nil, !holding, let index = form.hit(point, self) else { return nil }
        return (lamps[index], form.spot(index, self))
    }

    /// 点中了一片，就走进去
    func enter(_ point: CGPoint) -> Bool {
        guard show == nil, !holding, form.enter(point, self) else { return false }
        wake()
        return true
    }

    func visit(_ part: Int?) {
        guard show == nil else { return }
        form.visit(part, self)
        wake()
    }
}

// MARK: 小工具

func unit(_ x: Double) -> Double { min(1, max(0, x)) }
func mix(_ a: Double, _ b: Double, _ t: Double) -> Double { a + (b - a) * t }
func smooth(_ x: Double) -> Double { let t = unit(x); return t * t * (3 - 2 * t) }
/// 把一幕里的某一小段拉成 0…1
func part(_ p: Double, _ from: Double, _ to: Double) -> Double { unit((p - from) / (to - from)) }
func outBack(_ t: Double) -> Double { 1 + 2.4 * pow(t - 1, 3) + 1.4 * pow(t - 1, 2) }
