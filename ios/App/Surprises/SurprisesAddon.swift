import SwiftUI

/// 惊喜：放在共同的家里的一块，不占首页
struct SurprisesAddon: Addon, BondPart {
    let id = "surprises"

    func view(_ bond: Bond, _ me: Person, _ place: Place) -> AnyView { AnyView(Surprises(bond: bond, me: me, place: place)) }

    func notices(_ bonds: [Bond], _ me: Person, _ api: API) async -> [BondNotice] {
        var found: [BondNotice] = []
        for bond in bonds where bond.state == .together {
            for one in Surprise.fresh((try? await api.surprises(bond.id)) ?? [], me) {
                found.append(BondNotice(key: "\(me.id)/\(bond.id)/surprise/\(one.id)", bond: bond.id, from: one.made_by, words: "准备了一份惊喜"))
            }
        }
        return found
    }
}

private struct Surprises: View {
    let bond: Bond
    let me: Person
    let place: Place
    @State private var all: [Surprise]?
    @State private var busy = false
    @State private var problem: String?
    @Environment(\.page) private var page

    private var theme: any Theme { place.theme }
    private var together: Bool { bond.state == .together }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if let all, together || !all.isEmpty {
                HStack(spacing: 10) {
                    Text("惊喜").font(.headline).accessibilityAddTraits(.isHeader)
                    Text("由算法生成，没有接商家")
                        .font(.footnote)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 4)
                        .overlay(Capsule().stroke(theme.quiet.opacity(0.6)))
                }
                if together { make(all) }
                let newest = all.last, older = all.dropLast().reversed()
                if let newest { row(newest, big: true) }
                if !older.isEmpty {
                    LazyVGrid(columns: [GridItem(alignment: .top), GridItem(alignment: .top)], spacing: 24) { ForEach(older) { row($0, big: false) } }
                }
            }
        }
        .task(id: "\(place.api.base) \(place.news)") {
            if let next = try? await place.api.surprises(bond.id), !busy, !Task.isCancelled { all = next }
        }
    }

    private func row(_ one: Surprise, big: Bool) -> some View {
        SurpriseView(surprise: one, bond: bond, me: me, theme: theme, big: big, busy: busy) {
            reveal(name(one)) // 盒子可能只露出一半
            act { api in
                let opened = try await api.unwrap(one.id, in: bond.id)
                all = all?.map { $0.id == opened.id ? opened : $0 }
            }
        }
        .id(name(one))
    }

    private func reveal(_ id: String) { withAnimation(.smooth) { page?.scrollTo(id, anchor: .center) } }
    private func name(_ one: Surprise) -> String { "surprise-\(one.id)" }

    @ViewBuilder
    private func make(_ all: [Surprise]) -> some View {
        Text("从大家给看的事里挑两件，做成一件小物。拆开之前，准备的人也不知道里面是什么。").fixedSize(horizontal: false, vertical: true)
        if Surprise.canWrap(all, in: bond) {
            Button("准备一份惊喜") {
                act { api in
                    let made = try await api.wrap(bond.id)
                    self.all = (self.all ?? []).filter { $0.id != made.id } + [made]
                    try? await Task.sleep(for: .milliseconds(100)) // 等它排进页面
                    reveal(name(made))
                }
            }
            .buttonStyle(Pill(theme: theme, main: all.isEmpty))
            .disabled(busy)
        } else {
            Text("别人拆开上一份以后，就能准备下一份。").font(.footnote).foregroundStyle(theme.quiet)
        }
        if let problem { Text(problem).font(.callout) }
    }

    private func act(_ work: @escaping (API) async throws -> Void) {
        guard !busy else { return }
        busy = true
        problem = nil
        Task {
            defer { busy = false }
            do {
                try await work(place.api)
            } catch let API.Failure.refused(message, _) {
                problem = message
            } catch {
                problem = "没连上那台 Mac，这一步没有做成。"
            }
        }
    }
}

private struct SurpriseView: View {
    let surprise: Surprise
    let bond: Bond
    let me: Person
    let theme: any Theme
    let big: Bool
    let busy: Bool
    let open: () -> Void
    @State private var told: Bool

    init(surprise: Surprise, bond: Bond, me: Person, theme: any Theme, big: Bool, busy: Bool, open: @escaping () -> Void) {
        (self.surprise, self.bond, self.me, self.theme, self.big, self.busy, self.open) = (surprise, bond, me, theme, big, busy, open)
        _told = State(initialValue: surprise.inside != nil) // 进来时就拆过的，不再演一遍
    }

    var body: some View {
        VStack(spacing: 8) {
            ToyView(id: surprise.id, inside: surprise.inside, side: big ? 300 : 150, playing: !told, lively: big, onOpened: tell)
            VStack(spacing: 8) {
                if let inside = surprise.inside {
                    if told {
                        Text(inside.name).font(big ? .title3.bold() : .headline)
                        Text(surprise.madeOf(me, in: bond)).font(big ? .body : .footnote).foregroundStyle(theme.quiet)
                    }
                } else {
                    Text(surprise.made_by.id == me.id ? "我准备的一份惊喜" : "\(surprise.made_by.display_name) 准备的一份惊喜").font(.headline)
                    Button("拆开", action: open).buttonStyle(Pill(theme: theme)).frame(width: 150).disabled(busy)
                }
                let others = surprise.openedBy(in: bond)
                if !others.isEmpty, surprise.inside == nil || told {
                    Text("\(others.joined(separator: "、")) 拆开过了").font(.footnote).foregroundStyle(theme.quiet)
                }
            }
            .multilineTextAlignment(.center)
            .frame(minHeight: big ? 112 : 0, alignment: .top)
            .transition(.opacity)
        }
        .frame(maxWidth: .infinity)
    }

    private func tell() {
        withAnimation(.interpolatingSpring(theme.morph)) { told = true }
        guard let inside = surprise.inside else { return }
        AccessibilityNotification.Announcement("\(inside.name)。\(surprise.madeOf(me, in: bond))").post()
    }
}
