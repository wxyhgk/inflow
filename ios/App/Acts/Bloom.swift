import SwiftUI

/// 灯打开。
final class Bloom: Act {
    let seconds = 0.9

    func start(_ stage: Stage, _ show: Show) {
        show.grown = 1
        let lamp = stage.form.spot(stage.showing, stage).center
        stage.ring(lamp, reach: stage.scale * 0.3)
        stage.burst(lamp, count: 60, speed: 260)
    }

    func draw(_ g: GraphicsContext, _ stage: Stage, _ show: Show, _ p: Double, _ dt: Double) {
        show.open = outBack(p)
    }
}
