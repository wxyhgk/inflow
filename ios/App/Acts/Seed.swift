import SwiftUI

/// 一粒光落到根上。
final class Seed: Act {
    let seconds = 0.65

    func draw(_ g: GraphicsContext, _ stage: Stage, _ show: Show, _ p: Double, _ dt: Double) {
        show.veil = 0
        let fall = p * p
        let at = CGPoint(x: mix(stage.focus.x, stage.root.x, fall) + sin(fall * .pi) * stage.scale * 0.16,
                         y: mix(stage.focus.y, stage.root.y - 4, fall))
        stage.glow(g, at, 34, 1)
        stage.glow(g, at, 14, 1)
        stage.sparks.append(Spark(x: at.x, y: at.y, vy: -20, end: 0.6))
    }
}
