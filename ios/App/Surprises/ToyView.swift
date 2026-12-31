import SwiftUI

/// 一份惊喜的画面：没拆时是盒子；拆开的那一刻演一遍，之后是小物自己动，过一会儿停下，点一下又动。
struct ToyView: View {
    let id: Int
    let inside: Surprise.Inside?
    let side: Double
    let playing: Bool // 刚拆开，要演
    var lively = true // 一出来就动
    let onOpened: () -> Void

    @State private var act = ToyAct()
    @State private var running = false
    @State private var pops = 0
    @Environment(\.accessibilityReduceMotion) private var still

    var body: some View {
        TimelineView(.animation(paused: !running)) { timeline in
            Canvas { g, size in
                act.set(id, inside, playing: playing && !still)
                act.step(timeline.date)
                act.draw(g, size, side)
                let (rest, popped, opened) = (act.resting, act.popped, act.opened)
                guard rest || popped || opened else { return }
                (act.popped, act.opened) = (false, false)
                DispatchQueue.main.async {
                    if popped { pops += 1 }
                    if opened { onOpened() }
                    if rest { running = false }
                }
            }
        }
        .padding(-side * 0.15) // 盖子会飞出框，画布留大一圈
        .frame(width: side, height: side)
        .contentShape(.rect)
        .onTapGesture(perform: poke)
        .sensoryFeedback(.impact(weight: .heavy), trigger: pops)
        .accessibilityHidden(true)
        .onAppear {
            if inside != nil, lively, !still { poke() }
        }
        .onChange(of: inside) {
            if playing, still { return onOpened() }
            poke()
        }
    }

    private func poke() {
        guard !still else { return }
        act.poke()
        running = true
    }
}

/// 画面自己的钟。不是界面状态，只在画的时候往前走
final class ToyAct {
    private static let linger = 14.0 // 动这么多秒，然后慢慢停下
    private static let reach = 124.0 // 从中心到边有多少格

    private var shown: (id: Int, inside: Surprise.Inside?)?
    private var box: Look?
    private var toy: (look: Look, toy: any Toy)?
    private var icons: [Image] = []
    private var last: Date?
    private var time = 0.0
    private var until = 0.0
    private var shake = 0.0
    private(set) var since: Double?
    var popped = false
    var opened = false

    var resting: Bool { since == nil && shake < 0.02 && time >= until - 0.05 }

    /// 画之前都会来问一次。盒子换成了小物，就从拆开的第一刻演起
    func set(_ id: Int, _ inside: Surprise.Inside?, playing: Bool) {
        if let shown, shown == (id, inside) { return }
        since = playing && shown?.id == id && shown?.inside == nil && inside != nil ? 0 : nil
        shown = (id, inside)
        var dice = Dice(id * 7919)
        box = Look(&dice)
        toy = inside.flatMap { Toys.make($0.form, $0.seed) }
        icons = inside?.made_of.map { Image(Dopamine().icon($0.icon)) } ?? []
    }

    func poke() {
        last = nil
        if toy == nil {
            shake = 1
            until = time + 1.6
        } else {
            until = time + Self.linger
        }
    }

    func step(_ now: Date) {
        let dt = min(0.05, max(0, last.map { now.timeIntervalSince($0) } ?? 0))
        last = now
        time += dt * min(1, max(0, (until - time) / 1.5) + 0.02)
        shake *= exp(-dt * 3)
        guard let was = since else { return }
        since = was + dt
        if was < Wrapping.pop, was + dt >= Wrapping.pop { popped = true }
        if was + dt >= Wrapping.opening {
            since = nil
            opened = true
        }
    }

    func draw(_ g: GraphicsContext, _ size: CGSize, _ side: Double) {
        var g = g
        g.translateBy(x: size.width / 2, y: size.height / 2)
        g.scaleBy(x: side / Self.reach / 2, y: side / Self.reach / 2)
        if let box, toy == nil || since != nil { Wrapping.draw(g, box, t: time, shake: shake, since: since) }
        guard let (look, toy) = toy else { return }
        let grown = since.map(Wrapping.growth) ?? 1
        guard grown > 0 else { return }
        // 冲过头时拉长变瘦，回落时压扁变胖
        g.moved(y: 60 * (1 - grown), sx: grown * (1 + (1 - grown) * 0.35), sy: grown) {
            toy.draw($0, look, time + look.phase, icons.first, icons.dropFirst().first)
        }
    }
}
