import CoreGraphics
import simd

/// 镜头：看着 (x, y)，从 yaw、pitch 的方向，离 dist 远。now 带惯性地跟上 goal，所以拖起来是软的。
/// 和网页的 forms/town/camera.js、forms/island/view.js 同一套算法，多了用手指转。
struct Camera {
    struct Pose: Equatable {
        var x = 0.0, y = 0.0
        var yaw = Camera.front
        var pitch = 0.7
        var dist = 20.0
    }

    struct Lens {
        var view = matrix_identity_float4x4
        var eye = SIMD3<Float>()
        var right = SIMD3<Float>()
        var up = SIMD3<Float>()
        var back = SIMD3<Float>()
        var scale = 1.0
    }

    static let front = atan2(-0.907, -0.42) // 从岛指向看的人
    private static let half = tan(0.2) // 视野的一半
    static let closest = 7.0

    var now = Pose()
    var goal = Pose()
    private(set) var lens = Lens()
    private(set) var size = CGSize(width: 1, height: 1)
    var middle: CGPoint { CGPoint(x: size.width / 2, y: size.height * 0.45) }

    /// 整座岛刚好放得下
    static func home(_ plan: TownPlan, in size: CGSize) -> Pose {
        let reach = max(4.3, plan.bounds.r + 0.35) // 刚开始的小岛别顶满画面
        return Pose(x: plan.bounds.x, y: plan.bounds.y, dist: far(reach, reach * 0.76, in: size))
    }

    /// 走进一片地：从现在的方向看过去
    func inside(_ area: TownPlan.Area, home: Pose) -> Pose {
        Pose(x: area.x, y: area.y, yaw: goal.yaw, pitch: goal.pitch, dist: min(home.dist * 0.8, max(9, Self.far(area.r, area.r * 0.75, in: size))))
    }

    /// 离开了全景：拉近了，或者挪开了
    func strayed(from home: Pose, _ radius: Double) -> Bool {
        goal.dist < home.dist * 0.88 || hypot(goal.x - home.x, goal.y - home.y) > radius * 0.25
    }

    /// 离多远，左右 wide、上下 tall 才都放得下
    private static func far(_ wide: Double, _ tall: Double, in size: CGSize) -> Double {
        max(wide / (size.width * 0.5), tall / (size.height * 0.27)) * size.height / (2 * half)
    }

    /// 返回还在不在动
    mutating func step(_ dt: Double, still: Bool) -> Bool {
        let k = still ? 1 : 1 - exp(-dt * 9)
        func near(_ now: inout Double, _ to: Double, _ enough: Double) { now = abs(to - now) < enough ? to : now + (to - now) * k }
        near(&now.x, goal.x, 0.0004)
        near(&now.y, goal.y, 0.0004)
        near(&now.yaw, goal.yaw, 0.0004)
        near(&now.pitch, goal.pitch, 0.0004)
        near(&now.dist, goal.dist, 0.0004 * goal.dist)
        return now != goal
    }

    // MARK: 手指

    mutating func turn(_ dx: Double, _ dy: Double) {
        goal.yaw -= dx * 0.0075
        goal.pitch = min(1.35, max(0.32, goal.pitch + dy * 0.005))
    }

    /// 沿着地面推，dx、dy 是屏幕上的点数
    mutating func slide(_ dx: Double, _ dy: Double, within radius: Double) {
        let unit = 2 * Self.half * goal.dist / size.height
        let (c, s) = (cos(goal.yaw), sin(goal.yaw))
        let (across, deep) = (dx * unit, dy * unit / sin(goal.pitch))
        goal.x -= -s * across + c * deep
        goal.y -= c * across + s * deep
        let far = hypot(goal.x, goal.y)
        if far > radius { (goal.x, goal.y) = (goal.x / far * radius, goal.y / far * radius) }
    }

    /// 围着屏幕上的一点放大 by 倍
    mutating func zoom(_ by: Double, at point: CGPoint, home: Pose, within radius: Double) {
        let next = min(home.dist * 1.15, max(Self.closest, goal.dist / by))
        let kept = 1 - next / goal.dist
        slide((middle.x - point.x) * kept, (middle.y - point.y) * kept, within: radius)
        goal.dist = next
    }

    // MARK: 投影

    mutating func look(in size: CGSize) {
        self.size = size
        let (cy, sy, cp, sp) = (cos(now.yaw), sin(now.yaw), cos(now.pitch), sin(now.pitch))
        let back = SIMD3(cp * cy, cp * sy, sp), right = SIMD3(-sy, cy, 0), up = SIMD3(-sp * cy, -sp * sy, cp)
        let eye = SIMD3(now.x, now.y, 0) + back * now.dist
        let f = 1 / Self.half, near = max(0.5, now.dist * 0.2), far = now.dist * 2.4
        let (sx, sz) = (middle.x / size.width * 2 - 1, 1 - middle.y / size.height * 2)
        func row(_ v: SIMD3<Double>) -> SIMD4<Double> { SIMD4(v, -simd_dot(v, eye)) }
        let (r, u, b) = (row(right), row(up), row(back))
        // 深度 0…1，和 Metal 一致
        let rows = [r * (f * size.height / size.width) - b * sx, u * f - b * sz, b * (far / (near - far)) + SIMD4(0, 0, 0, near * far / (near - far)), -b]
        lens = Lens(view: simd_float4x4(rows: rows.map { SIMD4<Float>($0) }), eye: SIMD3<Float>(eye), right: SIMD3<Float>(right), up: SIMD3<Float>(up), back: SIMD3<Float>(back), scale: f * size.height / 2)
    }

    /// 世界里的一点 → 屏幕；k 是那里 1 个单位有多少点
    func project(_ point: SIMD3<Double>) -> (at: CGPoint, k: Double) {
        let c = lens.view * SIMD4<Float>(SIMD4(point, 1))
        let w = Double(c.w)
        return (CGPoint(x: (Double(c.x) / w + 1) / 2 * size.width, y: (1 - Double(c.y) / w) / 2 * size.height), lens.scale / w)
    }

    func ray(_ point: CGPoint) -> SIMD3<Float> {
        let x = Float((point.x - middle.x) / lens.scale), y = Float((middle.y - point.y) / lens.scale)
        return simd_normalize(lens.right * x + lens.up * y - lens.back)
    }
}
