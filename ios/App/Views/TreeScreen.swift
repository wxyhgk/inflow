import SwiftUI

/// 一个画面，一个动作：按住说话，松手，这件事就长出来。长成什么样子由形式决定。
struct TreeScreen: View {
    @AppStorage("theme") private var themeID = Themes.all[0].id
    @AppStorage("form") private var formID = Forms.all[0].id
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var life = Life(form: Forms.make(UserDefaults.standard.string(forKey: "form") ?? ""), theme: Themes.find(UserDefaults.standard.string(forKey: "theme") ?? ""))
    @State private var opened: OpenedLamp?

    private var theme: any Theme { Themes.find(themeID) }
    /// 直接写在画面上的字：白天用深色
    private func ink(_ bright: Bool) -> Color { bright ? Color(hex: 0x17305C) : theme.ink }

    var body: some View {
        GeometryReader { space in
            ZStack {
                canvas
                Heading(life: life, theme: theme, ink: ink(life.stage.signal.bright.top), themeID: $themeID, formID: $formID)
                    .shadow(color: (life.stage.signal.bright.top ? Color.white : .black).opacity(0.45), radius: 7) // 放大后楼会到字的后面
                    .opacity(life.holding || life.playing || life.face != .full ? 0 : 1)
                Group {
                    PressOrb(life: life, theme: theme)
                        .position(Stage.orbSpot(in: space.size))
                    Foot(life: life, theme: theme, ink: ink(life.stage.signal.bright.foot))
                }
                .opacity(life.face == .full ? 1 : 0)
                if life.link == .online {
                    ForEach(Addons.all, id: \.id) { $0.layer(Place(api: life.api, news: life.news, scenes: life.scenes, form: formID, theme: theme)) }
                        .opacity(life.holding || life.playing || life.face != .full ? 0 : 1)
                }
                if life.face == .closing, !life.playing { Closing(life: life, theme: theme, ink: ink(life.stage.signal.bright.foot)) }
                if let lamp = opened {
                    LampDetail(lamp: lamp, api: life.api, online: life.link == .online, theme: theme, onDid: life.did) { opened = nil }
                        .id(lamp.item.id)
                }
            }
            .frame(width: space.size.width, height: space.size.height)
            .animation(.easeOut(duration: 0.4), value: life.face)
            .animation(.easeOut(duration: 0.3), value: life.holding || life.playing)
        }
        .ignoresSafeArea()
        .preferredColorScheme(.dark)
        .sheet(item: $life.saying) { SaySheet(life: life, theme: theme, saying: $0) }
        .sheet(item: Binding(get: { life.welcome }, set: { _ in life.decline() })) {
            JoinSheet(life: life, theme: theme, notice: $0.notice)
        }
        .onChange(of: phase, initial: true) {
            switch phase {
            case .active: life.wake()
            case .background: life.rest()
            default: break
            }
        }
        .onChange(of: still, initial: true) { life.stage.still = still }
        .onChange(of: themeID, initial: true) { life.stage.theme = theme }
        .onChange(of: formID) { life.change(form: formID) }
        .task {
            // 停着的时候，天色也跟着时间走
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(60))
                life.stage.wake(0.3)
            }
        }
        .sensoryFeedback(.success, trigger: life.landed)
    }

    private var canvas: some View {
        let scenery = life.stage.form.scenery(life.stage, tapped: tap)
        return ZStack {
            if let scenery {
                scenery.id(formID)
            }
            TimelineView(.animation(paused: !life.stage.signal.running)) { timeline in
                Canvas { g, size in life.stage.draw(g, size: size, date: timeline.date) }
            }
            .contentShape(.rect)
            .onTapGesture(perform: tap)
            .allowsHitTesting(scenery == nil)
            .accessibilityLabel(life.stage.form.name)
            .accessibilityAction(named: "回到界面") { life.comeBack() }
            .accessibilityChildren {
                ForEach(life.stage.signal.walk.parts) { part in
                    Button("\(part.name)，\(part.count) 件") { life.stage.visit(part.id) }
                        .accessibilityHint("走进这片地")
                }
                ForEach(life.picked.map(life.lamp), id: \.id) { lamp in
                    Button("\(lamp.title)，\(lamp.done ? life.scenes.label(lamp.icon) : "还没做")") {
                        open(lamp.id, from: life.stage.focus, radius: 20)
                    }
                }
            }
        }
    }

    private func tap(_ point: CGPoint) {
        guard life.face == .full else {
            if !life.playing { life.comeBack() }
            return
        }
        guard !life.stage.enter(point), let hit = life.stage.lamp(near: point) else { return }
        open(hit.lamp.id, from: hit.spot.center, radius: hit.spot.radius)
    }

    private func open(_ id: Int, from center: CGPoint, radius: Double) {
        guard let item = life.items.first(where: { $0.id == id }) else { return }
        opened = OpenedLamp(item: item, icon: life.lamp(item).icon, center: center, radius: radius)
    }
}

private struct Heading: View {
    let life: Life
    let theme: any Theme
    let ink: Color
    @Binding var themeID: String
    @Binding var formID: String
    @State private var leaving = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text(verbatim: "inflow")
                    .font(.title2)
                    .foregroundStyle(ink)
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: 8)
                Menu {
                    Picker("样子", selection: $formID) {
                        ForEach(Forms.all, id: \.id) { Text($0.name).tag($0.id) }
                    }
                    Picker("配色", selection: $themeID) {
                        ForEach(Themes.all, id: \.id) { Text($0.name).tag($0.id) }
                    }
                    if API.Route.now.wider {
                        Button("重新找同一个 Wi-Fi 里的 Mac", systemImage: "wifi", action: life.searchAgain)
                    }
                    if life.link == .online, PassBox.has(life.api) {
                        Button("离开并删掉我的内容", systemImage: "trash", role: .destructive) { leaving = true }
                    }
                } label: {
                    Image(systemName: "swatchpalette.fill")
                        .font(.system(size: 17))
                        .foregroundStyle(theme.accent)
                        .frame(width: 44, height: 44)
                        .background(theme.card.opacity(0.6), in: .circle)
                }
                .accessibilityLabel("样子、配色与连接")
                .alert("离开并删掉？", isPresented: $leaving) {
                    Button("离开并删掉", role: .destructive) { Task { await life.leave() } }
                    Button("先留着", role: .cancel) {}
                } message: {
                    Text("你在那台 Mac 上的内容会全部删掉，不能恢复。")
                }
            }
            VStack(alignment: .leading, spacing: 8) {
                if life.link != .connecting {
                    let done = life.picked.count(where: \.done)
                    Text(verbatim: life.stage.form.tally(year: life.year, done: done, waiting: life.picked.count - done))
                }
                if life.link == .offline {
                    Text("离线演示")
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(Simulated.ink)
                        .padding(.horizontal, 9)
                        .padding(.vertical, 3)
                        .background(Simulated.fill, in: .capsule)
                }
            }
            .font(.subheadline)
            .foregroundStyle(ink.opacity(0.8))
            if life.stage.signal.walk.near {
                Button(life.stage.signal.walk.whole, systemImage: "arrow.uturn.backward") { life.stage.visit(nil) }
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(theme.ink)
                    .padding(.horizontal, 14)
                    .frame(minHeight: 44)
                    .background(theme.card.opacity(0.8), in: .capsule)
                    .padding(.top, 6)
                    .transition(.scale(scale: 0.6, anchor: .leading).combined(with: .opacity))
            }
            Spacer()
        }
        .animation(.interpolatingSpring(theme.morph), value: life.stage.signal.walk.near)
        .padding(.horizontal, 22)
        .padding(.top, 78)
    }
}

/// 光球：按下时弹性放大，松手弹回。
private struct PressOrb: View {
    let life: Life
    let theme: any Theme
    @GestureState private var pressed = false // 手势被打断时系统会自己还原

    var body: some View {
        Circle()
            .fill(.radialGradient(Gradient(colors: theme.orb), center: .init(x: 0.5, y: 0.4), startRadius: 0, endRadius: 36))
            .frame(width: 64, height: 64)
            .scaleEffect(pressed ? 1.36 : 1)
            .animation(.interpolatingSpring(theme.press), value: pressed)
            .contentShape(.circle.scale(1.7))
            .gesture(
                DragGesture(minimumDistance: 0).updating($pressed) { _, now, _ in now = true }
            )
            .onChange(of: pressed) { if pressed { life.press() } else { life.lift() } }
            .sensoryFeedback(trigger: pressed) { _, now in now ? .impact(weight: .medium) : .impact(weight: .light) }
            .accessibilityElement()
            .accessibilityLabel(life.holding ? "说完了" : "说话")
            .accessibilityHint(life.link == .offline ? "模拟语音" : "点一下开始，再点一下结束")
            .accessibilityAddTraits(.isButton)
            .accessibilityAction {
                if life.holding { life.lift() } else { life.press() }
            }
    }
}

private struct Foot: View {
    let life: Life
    let theme: any Theme
    let ink: Color

    private var blocked: String? {
        life.finder.denied && life.link == .offline ? "没有「本地网络」权限，找不到同一个 Wi-Fi 里的 Mac。可以在系统设置里为 inflow 打开。" : nil
    }

    var body: some View {
        VStack(spacing: 0) {
            Spacer()
            if !life.choices.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    Text("这个 Wi-Fi 里有 \(life.choices.count) 台，连哪一台？").font(.callout)
                    ForEach(life.choices) { server in
                        Button(server.name) { life.pick(server) }.buttonStyle(Pill(theme: theme))
                    }
                }
                .modifier(Card(theme: theme))
            } else if let message = life.support ?? life.notice ?? blocked {
                Text(message).font(.callout).accessibilityAddTraits(.updatesFrequently)
                    .modifier(Card(theme: theme))
            } else if let item = life.later, !life.holding, !life.hearing, !life.playing {
                LaterCard(life: life, item: item, theme: theme)
                    .modifier(Card(theme: theme))
            }
        }
        VStack {
            Spacer()
            HStack(spacing: 10) {
                Text(life.hearing ? "正在听清…" : life.holding ? "说完松手" : "按住，说说话")
                if life.link == .offline {
                    Text("模拟语音")
                        .font(.footnote)
                        .foregroundStyle(Simulated.ink)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 2)
                        .background(Simulated.fill, in: .rect(cornerRadius: 6))
                }
                Button("自己写") { life.write() }
                    .underline()
                    .foregroundStyle(life.stage.signal.bright.foot ? ink : theme.accent)
                    .frame(minHeight: 44)
            }
            .font(.subheadline)
            .foregroundStyle(ink)
            .padding(.bottom, 34)
        }
    }
}

/// 光球上方的一张卡
private struct Card: ViewModifier {
    let theme: any Theme

    func body(content: Content) -> some View {
        content
            .frame(maxWidth: .infinity, alignment: .leading)
            .foregroundStyle(theme.ink)
            .padding(16)
            .background(theme.card.opacity(0.94), in: .rect(cornerRadius: 24))
            .padding(.horizontal, 18)
            .padding(.bottom, 200)
    }
}

/// 记完一件事：一句话，一个出口。
private struct Closing: View {
    let life: Life
    let theme: any Theme
    let ink: Color

    var body: some View {
        VStack(spacing: 18) {
            Spacer()
            if let kept = life.kept {
                QuoteView(item: kept.id, api: life.api, ink: ink)
                    .id("\(kept.id) \(kept.regretted)") // 有了遗憾，要换一句合适的
                    .shadow(color: (ink == theme.ink ? Color.black : .white).opacity(0.5), radius: 8)
                    .padding(.horizontal, 34)
            }
            Text(life.parting).font(.title3).foregroundStyle(ink)
            if let kept = life.kept, !kept.done {
                Button { life.regret() } label: {
                    Label("有一点遗憾", systemImage: kept.regretted ? "checkmark.circle.fill" : "circle").font(.footnote)
                }
                .buttonStyle(Faint())
                .foregroundStyle(ink)
                .accessibilityAddTraits(kept.regretted ? .isSelected : [])
                .padding(.vertical, -10)
            }
            Button("好，去过今天") { life.goLive() }
                .buttonStyle(Pill(theme: theme))
                .frame(width: 220)
        }
        .padding(.bottom, 90)
        .frame(maxWidth: .infinity)
        .background(alignment: .bottom) {
            // 暗的画面上，字可能压在太阳或灯上，垫暗一点
            if !life.stage.signal.bright.foot {
                LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: theme.veil.opacity(0.85), location: 0.4), .init(color: theme.veil.opacity(0.9), location: 1)], startPoint: .top, endPoint: .bottom)
                    .containerRelativeFrame(.vertical) { height, _ in height * 0.5 }
                    .allowsHitTesting(false)
            }
        }
        .transition(.opacity)
    }
}

private struct JoinSheet: View {
    let life: Life
    let theme: any Theme
    let notice: String
    @State private var name = ""
    @State private var problem: String?
    @State private var sending = false
    @FocusState private var focused: Bool

    private var ready: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("大家怎么称呼你？").font(.headline)
                TextField("名字，最多 12 个字", text: $name)
                    .focused($focused)
                    .submitLabel(.join)
                    .onSubmit(send)
                    .padding(16)
                    .background(.white.opacity(0.1), in: .rect(cornerRadius: 18))
                Text(problem ?? notice).font(.footnote).foregroundStyle(problem == nil ? theme.quiet : theme.ink)
                Button("加入", action: send)
                .buttonStyle(Pill(theme: theme))
                .disabled(ready.isEmpty || sending)
            }
            .padding(24)
        }
        .foregroundStyle(theme.ink)
        .presentationDetents([.height(330)])
        .presentationBackground(theme.card)
        .onAppear { focused = true }
        .onChange(of: name) {
            // 服务端按 Unicode 码位数，最多 12 个
            while name.unicodeScalars.count > 12 { name.removeLast() }
        }
    }

    private func send() {
        guard !ready.isEmpty, !sending else { return }
        sending = true
        Task {
            problem = await life.join(ready)
            sending = false
        }
    }
}
