import SwiftUI

/// 小树：做过的事是一盏盏灯。没做到的不挂。
final class TreeForm: Form {
    let id = "tree"
    let name = "小树"
    private(set) var layout = Growth.layout(0)
    private(set) var before = Growth.layout(0) // 新的一件长出来之前
    private(set) var lampSize = 0.078

    func tally(year: Int, done: Int, waiting: Int) -> String { done == 0 ? "\(year) 年还没有灯。想说的时候，再说。" : "\(year) 年，\(done) 盏灯。" }
    let choice = "做到了，挂一盏灯；还没做，先替你记着。"
    let ready = "记下了，先替你留着。"
    func pick(_ items: [Item], year: Int) -> [Item] { Picks.doneThisYear(items, year) }

    func settle(_ stage: Stage) {
        before = Growth.layout(stage.lamps.count)
        layout = stage.show == nil ? before : Growth.layout(stage.lamps.count + 1)
    }

    func step(_ stage: Stage, _ dt: Double) {
        let count = stage.lamps.count + (stage.show == nil ? 0 : 1)
        let wanted = mix(0.078, 0.046, unit((Double(count) - 6) / 30))
        lampSize += (wanted - lampSize) * (stage.still ? 1 : 1 - exp(-dt * 3))
    }

    func busy(_ stage: Stage) -> Bool { !stage.still } // 枝叶一直轻轻地摇

    var layers: [any Layer] { [Backdrop(), TreeBody(form: self), TreeLamps(form: self)] }
    func ending() -> any Act { Bloom() }

    // MARK: 位置

    func root(_ stage: Stage) -> CGPoint { stage.ground }

    func at(_ node: Node, _ stage: Stage) -> CGPoint {
        let bend = stage.still ? 0 : sin(stage.time * 0.7 + node.y * 2.4) * 0.011 * pow(max(0, node.y), 1.6)
        return CGPoint(x: stage.ground.x + (node.x + bend) * stage.scale, y: stage.ground.y - node.y * stage.scale)
    }

    func hang(_ index: Int, _ stage: Stage) -> (center: CGPoint, top: CGPoint, swing: Double) {
        let top = at(layout.nodes[layout.branches[index].tip], stage)
        let swing = stage.still ? 0 : sin(stage.time * 1.1 + Double(index) * 1.7) * 0.07
        let cord = stage.scale * (0.022 + lampSize)
        return (CGPoint(x: top.x + sin(swing) * cord, y: top.y + cos(swing) * cord), top, swing)
    }

    func route(_ stage: Stage) -> [CGPoint] { layout.route(to: stage.showing).map { at(layout.nodes[$0], stage) } }
    func spot(_ index: Int, _ stage: Stage) -> Spot { Spot(center: hang(index, stage).center, radius: lampSize * stage.scale) }
}
