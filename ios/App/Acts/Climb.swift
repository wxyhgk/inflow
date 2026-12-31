import SwiftUI

/// 落地溅开，光顺着枝干爬上去，新枝跟着长出来。
final class Climb: Act {
    let seconds = 1.35

    func start(_ stage: Stage, _ show: Show) {
        stage.ring(stage.root, reach: stage.scale * 0.9, flat: 0.16)
        stage.ring(stage.root, reach: stage.scale * 0.5, flat: 0.16)
        stage.burst(CGPoint(x: stage.root.x, y: stage.root.y - 4), count: 46, speed: 230)
    }

    func draw(_ g: GraphicsContext, _ stage: Stage, _ show: Show, _ p: Double, _ dt: Double) {
        show.grown = smooth(part(p, 0.26, 1))
        let path = stage.form.route(stage)
        guard !path.isEmpty else { return }
        let head = smooth(p) * Double(path.count - 1), tail = max(0, head - 16)
        for i in Int(tail) ... Int(head) {
            let near = part(Double(i), tail - 1, head)
            stage.glow(g, path[i], 7 + near * 22, near * 0.75)
        }
    }
}
