import SwiftUI

/// 共同的家。分开以后是同一个地方，只是淡下来。
struct BondHome: View {
    let store: BondsStore
    let bond: Bond
    let me: Person
    let place: Place
    @State private var leaving = false

    private var theme: any Theme { place.theme }
    private var memory: Bool { bond.state == .memory }

    private var lead: String {
        switch bond.state {
        case .memory: "这里留着分开之前写下的事。"
        case .waiting: "\(bond.status)。答应以后，\(Bond.shared)"
        default: bond.kind != .couple ? "\(bond.kind.word)的事，放在同一个地方。" : "两边的事，放在同一个地方。"
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(bond.title).font(.title2.bold()).accessibilityAddTraits(.isHeader)
            Text(lead).foregroundStyle(theme.quiet).fixedSize(horizontal: false, vertical: true)
            if bond.state == .together, !bond.asked.isEmpty {
                Text("还在等 \(Bond.names(bond.asked)) 回答").font(.footnote).foregroundStyle(theme.quiet)
            }
        }
        SharedPicture(bond: bond, me: me, place: place).id("\(place.form) \(theme.id) \(memory)")
        ForEach(BondNotice.parts, id: \.id) { $0.view(bond, me, place) }
        ForEach(bond.byPerson(me), id: \.user.id) { group in
            Things(store: store, bond: bond, user: group.user, mine: group.user.id == me.id, things: group.things, theme: theme)
        }
        if !memory, bond.kind != .couple { more }
        if memory { putAway } else { leave }
    }

    /// 一家人里再添一个现场的人
    @ViewBuilder
    private var more: some View {
        let inside = Set(bond.people.map(\.user.id)), others = store.people.filter { !inside.contains($0.id) }
        if !others.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
                Text("再邀请一个人").font(.headline)
                ForEach(others) { one in
                    Button("邀请 \(one.user.display_name)") { store.act { try await $0.invite(one.id, to: bond.id) } }
                        .buttonStyle(Small())
                }
            }
        }
    }

    private var leave: some View {
        let waiting = bond.state == .waiting, couple = bond.kind == .couple
        return Button(waiting ? "撤回邀请" : couple ? "分开" : "离开这个家") { leaving = true }
            .buttonStyle(Small())
            .sheet(isPresented: $leaving) { Leaving(store: store, bond: bond, theme: theme) }
    }

    private var putAway: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button(bond.put_away ? "拿出来" : "收起来") {
                let on = !bond.put_away
                store.act { api in
                    try await api.putAway(bond.id, on)
                    if on { store.path = [] }
                }
            }
            .buttonStyle(Small())
            Text((bond.put_away ? "现在是收起来的。" : "收起来以后不再出现，「在一起」最下面能找回。") + "只有你自己看得到这个选择。")
                .font(.footnote).foregroundStyle(theme.quiet)
        }
    }
}

/// 画面里的每件事写成字。自己的每件都可以藏起来
private struct Things: View {
    let store: BondsStore
    let bond: Bond
    let user: Person
    let mine: Bool
    let things: [Bond.Thing]
    let theme: any Theme
    @State private var open = false

    var body: some View {
        let hidden = things.count(where: \.hidden)
        DisclosureGroup(isExpanded: $open) {
            LazyVStack(spacing: 0) {
                ForEach(things) { thing in
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(thing.title)
                            Text(thing.hidden ? "只有我看得到" : thing.done ? "做到了" : "还没做").font(.footnote).foregroundStyle(theme.quiet)
                        }
                        .opacity(thing.hidden ? 0.6 : 1)
                        Spacer()
                        if mine {
                            Button(thing.hidden ? "给看" : "藏起来") { store.act { try await $0.hide(thing.id, in: bond.id, !thing.hidden) } }
                                .buttonStyle(Small())
                                .accessibilityLabel("\(thing.hidden ? "给看" : "藏起来")：\(thing.title)")
                        }
                    }
                    .frame(minHeight: 60)
                }
            }
            .padding(.top, 8)
        } label: {
            HStack(spacing: 10) {
                Face(user: user, size: 32)
                Text(mine ? "我的事，哪些给看" : "\(user.display_name) 的事").bold().foregroundStyle(theme.ink)
                Spacer()
                Text("\(things.count) 件" + (hidden > 0 ? "，藏起来 \(hidden) 件" : "")).font(.footnote).foregroundStyle(theme.quiet)
            }
        }
        .modifier(Panel())
    }
}

/// 分开之前再说清楚一次
private struct Leaving: View {
    let store: BondsStore
    let bond: Bond
    let theme: any Theme
    @State private var hideMine = false
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let waiting = bond.state == .waiting, couple = bond.kind == .couple
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text(waiting ? "撤回这份邀请？" : couple ? "和 \(bond.people.first?.user.display_name ?? "对方") 分开" : "离开「\(bond.title)」").font(.title3.bold())
                if waiting {
                    Text("撤回后，两边都不会留下什么。")
                } else {
                    Text((couple ? "这里会成为你们各自的一份回忆" : "这里会成为你的一份回忆，其他人照旧")
                        + "，留着分开之前写下的事。之后新写的，彼此看不到；以前那些事如果改了标题或点亮，对方仍会看到。")
                    Toggle("把我的都藏起来，对方的回忆里就没有它们", isOn: $hideMine).tint(theme.accent)
                }
                HStack(spacing: 10) {
                    Button("取消") { dismiss() }
                    Button(waiting ? "撤回" : couple ? "分开" : "离开") {
                        dismiss()
                        store.act { api in if try await api.part(bond.id, hideMine: hideMine) == nil { store.path = [] } }
                    }
                }
                .buttonStyle(Pill(theme: theme, main: false))
            }
            .padding(24)
        }
        .scrollBounceBehavior(.basedOnSize)
        .foregroundStyle(theme.ink)
        .presentationDetents([.height(waiting ? 220 : 340)])
        .presentationBackground(theme.card)
    }
}
