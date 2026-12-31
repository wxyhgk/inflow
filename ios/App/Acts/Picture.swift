import SwiftUI

/// 画面显影，停一会儿，再缩成一粒光。
final class Picture: Act {
    let seconds = 2.25
    let overlap = 0.6
    private var rung = false

    func draw(_ g: GraphicsContext, _ stage: Stage, _ show: Show, _ p: Double, _ dt: Double) {
        let t = p * seconds
        let seen = smooth(t / 0.45), shrink = smooth(part(t, 1.75, 2.25))
        show.veil = 1 - shrink
        let size = stage.picture * mix(mix(1.06, 1, seen), 0.02, shrink) * 1.09
        stage.glow(g, stage.focus, size * 1.15, seen * 0.75)
        var g = g
        g.opacity = seen
        g.draw(Image(stage.theme.icon(show.lamp.icon)), in: stage.box(stage.focus, size / 2))
        if !rung, t > 0.2 {
            rung = true
            stage.ring(stage.focus, reach: stage.picture * 0.8)
        }
    }
}
