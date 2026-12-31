import SwiftUI

/// 时间线：真的一帧帧画，只是把钟拨快。
@MainActor
private final class Player {
    let stage = Stage(form: TreeForm(), theme: Dusk())
    var clock = Date(timeIntervalSince1970: 0)
    var done = 0

    init() {
        stage.now = { [unowned self] in clock }
        stage.onDone = { [unowned self] in done += 1 }
        frame()
    }

    func frame() {
        clock += 1 / 30
        let (stage, clock) = (stage, clock)
        let view = Canvas { g, size in stage.draw(g, size: size, date: clock) }.frame(width: 402, height: 874)
        _ = ImageRenderer(content: view).cgImage
    }

    func play(_ seconds: Double) { for _ in 0 ..< Int(seconds * 30) { frame() } }
}

private let lamp = Lamp(id: 1, title: "看日落", icon: "sea")

func run() throws { MainActor.assumeIsolated(all) }

@MainActor
private func all() {
    let whole = Player()
    whole.stage.hold(length: 3)
    whole.stage.hear("看日落")
    whole.play(0.2)
    let seconds = whole.stage.release(lamp, acts: Timeline.spoken(TreeForm()))
    whole.play(seconds / 2)
    check("演到一半时灯还没挂上", whole.stage.lamps.isEmpty && whole.done == 0)
    whole.play(seconds / 2 + 0.5)
    check("完整演完（\(seconds) 秒），灯挂上，只收尾一次", whole.stage.lamps == [lamp] && whole.done == 1)

    for skip in Timeline.spoken(TreeForm()).indices {
        let player = Player()
        var acts = Timeline.spoken(TreeForm())
        let gone = type(of: acts.remove(at: skip))
        player.play(player.stage.release(lamp, acts: acts) + 0.5)
        check("抽掉 \(gone) 仍能演完", player.stage.lamps == [lamp] && player.done == 1)
    }

    let again = Player()
    again.stage.release(lamp, acts: Timeline.spoken(TreeForm()))
    again.play(1)
    again.stage.hold(length: 3)
    check("中途再次按下，上一盏直接挂好", again.stage.lamps == [lamp] && again.done == 1 && again.stage.show == nil)

    let failed = Player()
    failed.stage.release(lamp, acts: Timeline.spoken(TreeForm()))
    failed.play(1)
    failed.stage.drop(lamp.id)
    failed.play(0.2)
    check("没存成时停下，不长灯", failed.stage.lamps.isEmpty && failed.stage.show == nil)

    let away = Player()
    away.stage.release(lamp, acts: Timeline.spoken(TreeForm()))
    away.clock += 60
    away.stage.resume()
    check("从后台回来已经过点，直接给结果", away.stage.lamps == [lamp] && away.done == 1)

    let better = Player()
    better.stage.set([lamp])
    better.stage.set([Lamp(id: 1, title: "看日落", icon: "stars")])
    better.play(0.1)
    let fading = better.stage.fades[1]?.from == "sea"
    better.play(1)
    check("后台补正了画：淡入新的，不重播动画", fading && better.stage.fades.isEmpty && better.stage.lamps.map(\.icon) == ["stars"] && better.stage.show == nil && better.done == 0)

    let midway = Player()
    midway.stage.release(lamp, acts: Timeline.spoken(TreeForm()))
    midway.play(1)
    midway.stage.set([Lamp(id: 1, title: "看日落", icon: "stars")])
    check("演到一半时补正，先演完", midway.stage.show?.lamp.icon == "sea")
    midway.play(7)
    check("演完后换上新的画，仍只有一盏", midway.stage.lamps.map(\.icon) == ["stars"] && midway.done == 1)

    let still = Player()
    still.stage.still = true
    still.stage.release(lamp, acts: Timeline.spoken(TreeForm()))
    check("减弱动态效果时，灯直接出现", still.stage.lamps == [lamp] && still.done == 1)
}
