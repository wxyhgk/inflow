import SwiftUI

/// 两个人或一家人的事放在同一个画面里，用自己选的那种形式画。只看不拖，点一下知道是谁的哪件事。
struct SharedPicture: View {
    let bond: Bond
    let me: Person
    let place: Place
    @State private var stage: Stage?
    @State private var badges = Badges()
    @State private var near: Bond.Thing?
    @Environment(\.accessibilityReduceMotion) private var still

    private var memory: Bool { bond.state == .memory }
    private var users: [Person] { bond.everyone(me) }
    private var year: Int { Calendar(identifier: .gregorian).component(.year, from: .now) }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            ZStack(alignment: .bottom) {
                if let stage {
                    // 画得比框大一些再裁掉上下，岛就能占满
                    Color.clear.overlay { canvas(stage).frame(height: 600).offset(y: 20) }
                }
                if let near, let who = users.first(where: { $0.id == near.by }) {
                    HStack(spacing: 8) {
                        Face(user: who, size: 24)
                        Text(near.title).lineLimit(1)
                        Text(who.id == me.id ? "我" : who.display_name).foregroundStyle(place.theme.quiet)
                    }
                    .font(.footnote)
                    .foregroundStyle(place.theme.ink)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 7)
                    .background(place.theme.card.opacity(0.94), in: .capsule)
                    .padding(12)
                    .transition(.scale(scale: 0.7, anchor: .bottom).combined(with: .opacity))
                }
            }
            .frame(height: 400)
            .frame(maxWidth: .infinity)
            .clipShape(.rect(cornerRadius: 28))
            .saturation(memory ? 0.4 : 1)
            .opacity(memory ? 0.62 : 1)
            .accessibilityElement()
            .accessibilityLabel("\(memory ? "回忆里的画面" : "共同的画面")：" + users.compactMap { user in
                let count = bond.shown.count { $0.by == user.id }
                return count == 0 ? nil : "\(user.id == me.id ? "我" : user.display_name) \(count) 件"
            }.joined(separator: "，"))
            HStack(spacing: 16) {
                ForEach(users.filter { user in bond.shown.contains { $0.by == user.id } }) { user in
                    HStack(spacing: 7) {
                        Face(user: user, size: 26)
                        Text(user.id == me.id ? "我" : user.display_name).font(.subheadline)
                    }
                }
            }
            .opacity(memory ? 0.7 : 1)
            .accessibilityHidden(true)
        }
        .animation(.interpolatingSpring(place.theme.morph), value: near)
        .onAppear(perform: build)
        .onChange(of: bond) { fill() }
    }

    private func canvas(_ stage: Stage) -> some View {
        ZStack {
            if let scenery = stage.form.scenery(stage, tapped: { _ in }) { scenery.allowsHitTesting(false) }
            TimelineView(.animation(paused: !stage.signal.running)) { timeline in
                Canvas { g, size in stage.draw(g, size: size, date: timeline.date) }
            }
            .contentShape(.rect)
            .onTapGesture { point in
                let hit = stage.lamp(near: point)?.lamp.id
                near = bond.shown.first { $0.id == hit }
            }
        }
    }

    private func build() {
        guard stage == nil else { return }
        let next = Stage(form: Forms.make(place.form), theme: place.theme)
        next.layers = [badges] // 这里不说话，光球和文字都不出来
        next.resting = true
        next.still = still || memory
        next.seed = bond.id
        stage = next
        fill()
    }

    private func fill() {
        guard let stage else { return }
        let who = Dictionary(uniqueKeysWithValues: users.map { ($0.id, $0) })
        badges.people = bond.shown.reduce(into: [:]) { $0[$1.id] = who[$1.by] }
        if let near, !bond.shown.contains(where: { $0.id == near.id }) { self.near = nil }
        stage.still = still || memory
        stage.set(stage.form.pick(bond.shown.map(\.item), year: year).map {
            Lamp(id: $0.id, title: $0.title, icon: $0.scene?.icon ?? place.scenes.icon(for: $0.title), done: $0.done)
        })
    }
}
