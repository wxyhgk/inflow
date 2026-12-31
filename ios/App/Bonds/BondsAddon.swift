import SwiftUI

/// 在一起、一家人
struct BondsAddon: Addon {
    let id = "bonds"
    func layer(_ place: Place) -> AnyView { AnyView(BondsLayer(place: place)) }
}

/// 别的附加功能想放进共同的家里的一块。照着写，登记到 `Addons.all` 就会出现；这里不知道它们是谁
@MainActor
protocol BondPart {
    var id: String { get }
    func view(_ bond: Bond, _ me: Person, _ place: Place) -> AnyView
    /// 值得从首页顶上弹一条的事
    func notices(_ bonds: [Bond], _ me: Person, _ api: API) async -> [BondNotice]
}

/// 从首页顶上弹出来的一条，每条只弹一次，点开到那个家
struct BondNotice: Equatable {
    var key: String
    var bond: Int
    var from: Person
    var words: String

    @MainActor static var parts: [any BondPart] { Addons.all.compactMap { $0 as? any BondPart } }
}

/// 这个模块读到的东西，和正在做的一个动作
@MainActor @Observable
final class BondsStore {
    private(set) var me: Person?
    private(set) var bonds: [Bond] = []
    private(set) var people: [Neighbour] = []
    private(set) var hellos: [Hello] = []
    private(set) var busy = false
    var problem: String?
    var path: [Stop] = []

    enum Stop: Hashable {
        case bond(Int)
        case ask(Person)
        case family
        case away
    }

    @ObservationIgnored var api: API?

    func load() async {
        guard let api else { return }
        // 读不到就留着上次的，下次有变化再读
        guard let me = try? await api.bondsMe(), let bonds = try? await api.bonds() else { return }
        let people = (try? await api.nearby()) ?? people, hellos = (try? await api.hellos()) ?? hellos
        guard !Task.isCancelled else { return }
        if self.me != me { self.me = me }
        if self.bonds != bonds { self.bonds = bonds }
        if self.people != people { self.people = people }
        if self.hellos != hellos { self.hellos = hellos }
    }

    /// 做一件事，做完重新读一遍
    func act(_ work: @escaping (API) async throws -> Void) {
        guard let api, !busy else { return }
        busy = true
        Task {
            defer { busy = false }
            do {
                try await work(api)
            } catch let API.Failure.refused(message, _) {
                problem = message
            } catch {
                problem = "没连上那台 Mac，这一步没有做成。"
            }
            await load()
        }
    }
}

/// 首页右上角的入口，和有人邀请时弹出来的一条
private struct BondsLayer: View {
    let place: Place
    @State private var store = BondsStore()
    @State private var open = false
    @State private var call: BondNotice?
    @Environment(\.accessibilityVoiceOverEnabled) private var speaking

    private var waiting: Bool { !store.hellos.isEmpty || store.bonds.contains { $0.state == .invited } }

    var body: some View {
        ZStack {
            VStack {
                HStack {
                    Spacer()
                    Button { open = true } label: {
                        Image(systemName: "person.2.fill")
                            .font(.system(size: 16))
                            .foregroundStyle(place.theme.accent)
                            .frame(width: 44, height: 44)
                            .background(place.theme.card.opacity(0.6), in: .circle)
                            .overlay(alignment: .topTrailing) {
                                if waiting { Circle().fill(place.theme.accent).frame(width: 12, height: 12).overlay(Circle().stroke(place.theme.card, lineWidth: 2)) }
                            }
                    }
                    .accessibilityLabel("在一起、一家人")
                    .accessibilityValue(waiting ? "有人在等你回答" : "")
                }
                Spacer()
            }
            .padding(.top, 126)
            .padding(.horizontal, 22)
            VStack {
                if let call {
                    Calling(notice: call, theme: place.theme) {
                        store.path = [.bond(call.bond)]
                        self.call = nil
                        open = true
                    } close: { self.call = nil }
                        .transition(.move(edge: .top).combined(with: .scale(scale: 0.6)).combined(with: .opacity))
                }
                Spacer()
            }
            .padding(.top, 62)
            .padding(.horizontal, 14)
        }
        .animation(.interpolatingSpring(place.theme.morph), value: call?.key)
        .task(id: "\(place.api.base) \(place.news)") {
            store.api = place.api
            await store.load()
            await ring()
        }
        .task(id: call?.key) {
            guard call != nil, !speaking else { return }
            try? await Task.sleep(for: .seconds(9))
            if !Task.isCancelled { call = nil } // 右上角的小圆点还在
        }
        .sheet(isPresented: $open, onDismiss: { store.path = [] }) { BondsPages(store: store, place: place) }
    }

    /// 每份邀请只弹一次
    private func ring() async {
        guard let me = store.me else { return }
        if let shown = call, !store.bonds.contains(where: { $0.id == shown.bond }) { call = nil } // 撤回了
        let saved = UserDefaults.standard, server = place.api.id
        var seen = saved.stringArray(forKey: "bondsSeen") ?? []
        var next = Bond.next(store.bonds, me, seen: seen, server: server).flatMap { bond in
            bond.inviter.map { BondNotice(key: bond.mark(me, server: server), bond: bond.id, from: $0, words: bond.kind == .couple ? "想和你在一起" : "邀请你成为\(bond.kind.word)") }
        }
        for part in BondNotice.parts where next == nil {
            next = await part.notices(store.bonds, me, place.api)
                .map { BondNotice(key: "\(server ?? "")/\($0.key)", bond: $0.bond, from: $0.from, words: $0.words) }
                .first { !seen.contains($0.key) }
        }
        guard !Task.isCancelled, call == nil, let next else { return }
        let there = open && store.path == [.bond(next.bond)] // 正在那个家里，东西就在眼前
        guard !open || there else { return }
        seen.append(next.key)
        saved.set(Array(seen.suffix(100)), forKey: "bondsSeen")
        if !there { call = next }
    }
}

private struct Calling: View {
    let notice: BondNotice
    let theme: any Theme
    let open: () -> Void
    let close: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            Button(action: open) {
                HStack(spacing: 12) {
                    Face(user: notice.from, size: 40)
                    Text("\(Text(notice.from.display_name).bold()) \(notice.words)")
                        .multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                }
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            Button(action: close) { Image(systemName: "xmark").font(.footnote.bold()).frame(width: 44, height: 44) }
                .accessibilityLabel("先放着")
        }
        .foregroundStyle(theme.ink)
        .padding(.leading, 12)
        .padding(.vertical, 8)
        .background(theme.card, in: .capsule)
        .shadow(color: .black.opacity(0.3), radius: 16, y: 6)
    }
}
