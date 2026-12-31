import SwiftUI

/// 楼从地里弹出来，抖两下站稳。代替 Bloom。
final class Rise: Act {
    static let length = 1.35 // 秒
    let seconds = Rise.length
    let overlap = 0.3 // 光还没散，楼就冒头了

    func start(_ stage: Stage, _ show: Show) {
        show.grown = 1
        let spot = stage.form.spot(stage.showing, stage)
        stage.ring(spot.center, reach: spot.radius * 3.4, flat: 0.55)
        stage.burst(spot.center, count: 44, speed: 220)
    }

    func draw(_ g: GraphicsContext, _ stage: Stage, _ show: Show, _ p: Double, _ dt: Double) {
        show.open = Self.spring(p * seconds)
    }

    /// 0 → 1，中间会冲过头
    static func spring(_ t: Double) -> Double {
        t <= 0 ? 0 : t >= length ? 1 : 1 - exp(-4.6 * t) * cos(10.5 * t) * (1 - t / length)
    }

    /// 长高时变瘦，压扁时变胖
    static func squash(_ tall: Double) -> (wide: Double, high: Double) {
        (tall <= 0 ? 0 : 1 + (1 - tall) * 0.42, max(0, tall))
    }
}
