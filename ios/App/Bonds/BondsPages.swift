import SwiftUI

/// 从首页打开的几页：有哪些、邀请谁、收到的邀请、共同的家
struct BondsPages: View {
    @Bindable var store: BondsStore
    let place: Place
    @Environment(\.dismiss) private var dismiss

    private var theme: any Theme { place.theme }

    var body: some View {
        NavigationStack(path: $store.path) {
            page("在一起") { Everyone(store: store, theme: theme) }
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) { Button("好了") { dismiss() } }
                }
                .navigationDestination(for: BondsStore.Stop.self) { stop in
                    switch stop {
                    case let .bond(id): one(id)
                    case let .ask(person): page("在一起") { Ask(store: store, person: person, theme: theme) }
                    case .family: page("一家人") { Family(store: store, theme: theme) }
                    case .away: page("收起来的回忆") { Away(store: store, theme: theme) }
                    }
                }
        }
        .tint(theme.accent)
        .foregroundStyle(theme.ink)
        .presentationBackground(theme.card)
        .alert("没有做成", isPresented: Binding(get: { store.problem != nil }, set: { if !$0 { store.problem = nil } })) {
            Button("好") {}
        } message: { Text(store.problem ?? "") }
    }

    @ViewBuilder
    private func one(_ id: Int) -> some View {
        if let bond = store.bonds.first(where: { $0.id == id }), let me = store.me {
            if bond.state == .invited {
                page("") { Invitation(store: store, bond: bond, theme: theme) }
            } else {
                page("") { BondHome(store: store, bond: bond, me: me, place: place) }
            }
        } else {
            page("") { Text("这里已经没有内容了。邀请可能被撤回了，或者没有答应。").foregroundStyle(theme.quiet) }
        }
    }

    private func page(_ title: String, @ViewBuilder content: () -> some View) -> some View {
        let content = content()
        return ScrollViewReader { page in
            ScrollView {
                VStack(alignment: .leading, spacing: 20) { content }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 20)
                    .padding(.bottom, 40)
            }
            .environment(\.page, page)
        }
        .scrollDismissesKeyboard(.interactively)
        .containerBackground(theme.card, for: .navigation)
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .disabled(store.busy)
    }
}

/// 在一起的、等回答的，和身边的人
private struct Everyone: View {
    let store: BondsStore
    let theme: any Theme

    var body: some View {
        let kept = store.bonds.filter { !$0.put_away }
        if !kept.isEmpty { Rows(bonds: kept, theme: theme) }

        ForEach(store.hellos) { hello in
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 12) {
                    Face(user: hello.other, size: 40)
                    Text("\(Text(hello.other.display_name).bold()) 和你打招呼")
                }
                HStack(spacing: 10) {
                    Button("先不了") { store.act { try await $0.respond(hello.id, accept: false) } }
                    Button("认识一下") { store.act { try await $0.respond(hello.id, accept: true) } }
                }
                .buttonStyle(Pill(theme: theme, main: false))
            }
            .modifier(Panel())
        }

        if store.people.isEmpty {
            Text("身边还没有别人。同一个 Wi-Fi 里有人加入后，会出现在这里。")
                .font(.callout).foregroundStyle(theme.quiet)
        } else {
            VStack(alignment: .leading, spacing: 4) {
                Text("身边的人").font(.headline).padding(.bottom, 6)
                ForEach(store.people) { one in
                    HStack(spacing: 12) {
                        Face(user: one.user, size: 40)
                        Text(one.user.display_name)
                        Spacer()
                        relation(one)
                    }
                    .frame(minHeight: 56)
                }
            }
            NavigationLink("成为一家人", value: BondsStore.Stop.family)
                .buttonStyle(Pill(theme: theme, main: false))
        }

        if store.bonds.contains(where: \.put_away) {
            NavigationLink(value: BondsStore.Stop.away) {
                Text("收起来的回忆").font(.footnote).underline().foregroundStyle(theme.quiet).frame(minHeight: 44)
            }
        }
    }

    @ViewBuilder
    private func relation(_ one: Neighbour) -> some View {
        if Bond.couple(store.bonds, with: one.id) != nil {
            EmptyView() // 上面已经有了
        } else if one.connection?.status == "accepted" {
            NavigationLink("邀请在一起", value: BondsStore.Stop.ask(one.user)).buttonStyle(Small())
        } else if one.connection?.status == "pending" {
            if !store.hellos.contains(where: { $0.other.id == one.id }) {
                Text("等待回应").font(.footnote).foregroundStyle(theme.quiet)
            }
        } else {
            Button("打招呼") { store.act { try await $0.greet(one.id) } }
                .buttonStyle(Small())
                .accessibilityLabel("和 \(one.user.display_name) 打招呼")
        }
    }
}

private struct Rows: View {
    let bonds: [Bond]
    let theme: any Theme

    var body: some View {
        VStack(spacing: 10) {
            ForEach(bonds) { bond in
                NavigationLink(value: BondsStore.Stop.bond(bond.id)) {
                    HStack(spacing: 12) {
                        HStack(spacing: -12) {
                            ForEach(bond.people.prefix(4), id: \.user.id) { Face(user: $0.user, size: 40) }
                        }
                        Text(bond.title).bold()
                        Spacer()
                        Text(bond.status).font(.footnote).foregroundStyle(theme.quiet)
                        Image(systemName: "chevron.right").font(.caption.bold()).foregroundStyle(theme.quiet)
                    }
                    .modifier(Panel())
                    .saturation(bond.state == .memory ? 0.4 : 1)
                    .opacity(bond.state == .memory ? 0.7 : 1)
                }
                .buttonStyle(.plain)
            }
        }
    }
}

private struct Away: View {
    let store: BondsStore
    let theme: any Theme

    var body: some View {
        let away = store.bonds.filter(\.put_away)
        if away.isEmpty { Text("这里是空的。").foregroundStyle(theme.quiet) } else { Rows(bonds: away, theme: theme) }
    }
}

/// 邀请一个人在一起：发出之前，说清对方答应以后会怎样
private struct Ask: View {
    let store: BondsStore
    let person: Person
    let theme: any Theme

    var body: some View {
        Face(user: person, size: 64)
        Text("邀请 \(person.display_name) 在一起").font(.title2.bold())
        Terms(title: "\(person.display_name) 答应以后")
        Button("发出邀请") {
            store.act { api in store.path = [.bond(try await api.start(.couple, [person.id]).id)] }
        }
        .buttonStyle(Pill(theme: theme))
    }
}

private struct Family: View {
    let store: BondsStore
    let theme: any Theme
    @State private var picked: Set<Int> = []
    @State private var name = ""

    private var chosen: [Int] { store.people.map(\.id).filter(picked.contains) } // 有人可能刚离开

    var body: some View {
        Text("想和谁成为一家人？").font(.title2.bold())
        VStack(spacing: 4) {
            ForEach(store.people) { one in
                let on = picked.contains(one.id)
                Button { if on { picked.remove(one.id) } else { picked.insert(one.id) } } label: {
                    HStack(spacing: 12) {
                        Face(user: one.user, size: 40)
                        Text(one.user.display_name)
                        Spacer()
                        Image(systemName: on ? "checkmark.circle.fill" : "circle").font(.title3).foregroundStyle(on ? theme.accent : theme.quiet)
                    }
                    .frame(minHeight: 56)
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        TextField("给家起个名字，也可以不起", text: $name)
            .padding(16)
            .background(.white.opacity(0.1), in: .rect(cornerRadius: 18))
            .onChange(of: name) { while name.unicodeScalars.count > 12 { name.removeLast() } }
        Terms(title: "他们答应以后")
        Button("发出邀请") {
            let (people, name) = (chosen, name.trimmingCharacters(in: .whitespacesAndNewlines))
            store.act { api in store.path = [.bond(try await api.start(.family, people, name: name).id)] }
        }
        .buttonStyle(Pill(theme: theme))
        .disabled(chosen.isEmpty)
    }
}

/// 收到邀请：先说清答应以后会怎样，两个回答一样大
private struct Invitation: View {
    let store: BondsStore
    let bond: Bond
    let theme: any Theme

    var body: some View {
        let from = bond.inviter, others = bond.here.dropFirst()
        if let from { Face(user: from, size: 64) }
        Text("\(from?.display_name ?? "有人") \(bond.kind == .couple ? "想和你在一起" : "邀请你成为\(bond.name.isEmpty ? "" : "「\(bond.name)」的")\(bond.kind.word)")")
            .font(.title2.bold())
        if !others.isEmpty { Text("已经在里面的还有 \(Bond.names(Array(others)))。").foregroundStyle(theme.quiet) }
        Terms(title: "答应以后", leaving: true)
        HStack(spacing: 10) {
            Button("先不了") { answer(false) }
            Button("答应") { answer(true) }
        }
        .buttonStyle(Pill(theme: theme, main: false))
    }

    private func answer(_ yes: Bool) {
        store.act { api in
            try await api.answer(bond.id, accept: yes)
            if !yes { store.path = [] }
        }
    }
}

private struct Terms: View {
    let title: String
    var leaving = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).font(.headline)
            Text(Bond.shared)
            if leaving { Text("以后想分开，随时都可以，不需要说明理由。") }
        }
        .fixedSize(horizontal: false, vertical: true)
        .modifier(Panel())
    }
}

struct Panel: ViewModifier {
    func body(content: Content) -> some View {
        content
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(16)
            .background(.white.opacity(0.07), in: .rect(cornerRadius: 22))
    }
}

/// 一行末尾的小按钮
struct Small: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.subheadline.weight(.medium))
            .padding(.horizontal, 16)
            .frame(minHeight: 44)
            .background(.white.opacity(0.1), in: .capsule)
            .opacity(configuration.isPressed ? 0.7 : 1)
    }
}

extension EnvironmentValues {
    /// 所在的这一页，里面的东西可以让它滚到自己这里
    @Entry var page: ScrollViewProxy?
}
