import Foundation
import simd

/// 交给 LifeTown 的一件事。楼的样子只看这几样。
struct TownItem: Equatable {
    var id: Int
    var key: String
    var title: String
    var done: Bool
}

/// 平面图：每件事在哪，光走哪条路过去。算得很快，先到。
struct TownPlan: Decodable {
    struct Plot: Decodable { let x: Double, y: Double, size: Double }

    /// 刚好圈住整座岛的圆
    struct Bounds: Decodable { let x: Double, y: Double, r: Double }
    /// 同一类事长成的一片地；items 是第几件
    struct Area: Decodable { let land: Int, x: Double, y: Double, r: Double, count: Int, items: [Int], name: String, color: Int }

    let radius: Double
    let water: Double
    let spots: [Plot]
    let routes: [[[Double]]]
    let bounds: Bounds
    let areas: [Area]
}

/// 全部三角形，以及哪一段是哪栋楼。
struct TownModel {
    struct Part: Decodable {
        var step: Int? // 第几件事带来的；没有的一直都在
        var id: Int? // 有编号的是楼，其余是树、广场和路
        let first: Int
        let count: Int
        let base: SIMD3<Float>
        let axis: SIMD3<Float>
    }

    let items: [TownItem]
    let plan: TownPlan
    let positions: Data // 每点 3 个 Float
    let normals: Data
    let colors: Data // 每点 RGBA，A 是夜里自己发多亮
    let indices: Data // UInt32
    let parts: [Part]
    let lights: [Float] // 每盏 x y z 大小 红 绿 蓝 空
    let shore: Shore

    /// 手指点中了哪栋楼：从眼睛射一条线，取最近的三角形
    func hit(from eye: SIMD3<Float>, along ray: SIMD3<Float>) -> Int? {
        var near = Float.infinity, found: Int?
        positions.withUnsafeBytes { raw in
            indices.withUnsafeBytes { list in
                let (p, index) = (raw.bindMemory(to: Float.self), list.bindMemory(to: UInt32.self))
                func corner(_ k: Int) -> SIMD3<Float> {
                    let v = Int(index[k]) * 3
                    return SIMD3(p[v], p[v + 1], p[v + 2])
                }
                for part in parts where part.id != nil {
                    // 离得远的整栋跳过
                    let to = part.base + part.axis - eye
                    if simd_length(to - ray * simd_dot(to, ray)) > 2.6 { continue }
                    for k in stride(from: part.first, to: part.first + part.count, by: 3) {
                        let a = corner(k), ab = corner(k + 1) - a, ac = corner(k + 2) - a
                        let h = simd_cross(ray, ac), det = simd_dot(ab, h)
                        guard abs(det) > 1e-9 else { continue }
                        let s = eye - a, u = simd_dot(s, h) / det
                        guard u >= 0, u <= 1 else { continue }
                        let q = simd_cross(s, ab), v = simd_dot(ray, q) / det
                        guard v >= 0, u + v <= 1 else { continue }
                        let far = simd_dot(ac, q) / det
                        if far > 0, far < near { (near, found) = (far, part.id) }
                    }
                }
            }
        }
        return found
    }
}

/// 岛的地面：一张方格纸，每格记着离岸多远（正数在岸里）和草是什么颜色。沙滩、草地、浪花都从它来。
/// 模型里只有地面的高低，这里从坡度反推出离岸的距离；平的地方，按离坡多远接着往外量。
struct Shore {
    static let side = 150
    static let far: Float = -4.6
    let span: Float // 方格纸的半边长
    let inside: [Float]
    let tints: [Float] // 每格红绿蓝

    init(span: Float, inside: [Float], tints: [Float]) { (self.span, self.inside, self.tints) = (span, inside, tints) }

    init(positions: Data, tints: Data) {
        let n = Self.side
        self.tints = tints.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
        let points = positions.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
        span = -points[0]
        let unit = span * 2 / Float(n - 1)
        var f = [Float](repeating: .nan, count: n * n)
        for k in f.indices {
            let z = Double(points[k * 3 + 2])
            if z < 0, z > -0.42 {
                let s = -z / 0.42
                f[k] = Float(0.34 - 0.62 * (0.5 - sin(asin(1 - 2 * s) / 3)))
            } else if z <= -0.42, z > -0.9199 {
                f[k] = Float(-0.28 - (-0.42 - z) / 0.5 * 1.2)
            }
        }
        let flat = f.indices.map { points[$0 * 3 + 2] >= 0 }
        let known = f.map { !$0.isNaN }
        guard known.contains(true) else { inside = f.map { _ in Self.far }; return }
        // 岸里往上加，海里往下减，一格一格量过去
        for k in f.indices where !known[k] { f[k] = flat[k] ? 1e6 : -1e6 }
        for turn in 0 ..< 8 {
            for a in 0 ..< n {
                for b in 0 ..< n {
                    let i = turn & 1 == 0 ? b : n - 1 - b, j = turn & 2 == 0 ? a : n - 1 - a
                    let k = j * n + i
                    if known[k] { continue }
                    let sign: Float = flat[k] ? 1 : -1
                    func at(_ i: Int, _ j: Int) -> Float { i < 0 || j < 0 || i >= n || j >= n ? 1e6 : sign * f[j * n + i] }
                    let x = min(at(i - 1, j), at(i + 1, j)), y = min(at(i, j - 1), at(i, j + 1))
                    let gap = abs(x - y)
                    let next = gap >= unit ? min(x, y) + unit : (x + y + (2 * unit * unit - gap * gap).squareRoot()) / 2
                    if next < sign * f[k] { f[k] = sign * next }
                }
            }
        }
        inside = f.map { max(Self.far, $0) }
    }

    /// 还沉在水下的样子，第一次打开时从这里浮上来
    var sunk: Shore { Shore(span: span, inside: inside.map { $0 - 2.4 }, tints: tints) }

    /// 换到另一张大小不同的方格纸上，好从旧的岛慢慢变成新的
    func resampled(to other: Float) -> Shore {
        let n = Self.side, last = Float(n - 1)
        guard other != span else { return self }
        var (far, color) = ([Float](repeating: Self.far, count: n * n), [Float](repeating: 0, count: n * n * 3))
        for k in 0 ..< n * n {
            func place(_ i: Int) -> Float { (Float(i) / last * 2 * other - other + span) / (2 * span) * last }
            let (x, y) = (place(k % n), place(k / n))
            // 纸外面是海，草色取最近的那格
            let (cx, cy) = (min(last, max(0, x)), min(last, max(0, y)))
            let (i, j) = (min(n - 2, Int(cx)), min(n - 2, Int(cy)))
            let (u, v) = (cx - Float(i), cy - Float(j))
            func blend(_ list: [Float], _ size: Int, _ q: Int) -> Float {
                func at(_ i: Int, _ j: Int) -> Float { list[(j * n + i) * size + q] }
                return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
            }
            if x == cx, y == cy { far[k] = blend(inside, 1, 0) }
            for q in 0 ..< 3 { color[k * 3 + q] = blend(tints, 3, q) }
        }
        return Shore(span: other, inside: far, tints: color)
    }
}
