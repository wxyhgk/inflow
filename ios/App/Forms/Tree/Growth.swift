import Foundation

struct Node {
    var x: Double
    var y: Double
    var parent: Int
    var r = 0.0
}

struct Branch {
    var path: [Int]
    var tip: Int
}

/// 坐标：起点 (0,0)，y 向上，整体高约 1。
struct TreeLayout {
    var nodes: [Node]
    var branches: [Branch]

    /// 从根走到第 index 件事
    func route(to index: Int) -> [Int] {
        var path: [Int] = []
        var at = branches[index].tip
        while at >= 0 {
            path.append(at)
            at = nodes[at].parent
        }
        return path.reversed()
    }
}

/// 与前端的 growth.js 同一算法，checks/run.sh 会逐点对比两边的结果。
enum Growth {
    private static let step = 0.026
    private static let tipRadius = 0.0042
    private static let bare = 15 // 树本来就有的枝，还没挂灯
    private static let crown = (y: 0.66, rx: 0.47, ry: 0.31)

    private static func halton(_ index: Int, _ base: Int) -> Double {
        var result = 0.0, fraction = 1.0, i = index
        while i > 0 {
            fraction /= Double(base)
            result += fraction * Double(i % base)
            i /= base
        }
        return result
    }

    private struct Spot { var x: Double, y: Double }

    private static func place(_ taken: [Spot], from start: Int) -> (Spot, Int) {
        var gap = 0.205, n = start
        while true {
            let angle = halton(n, 2) * .pi * 2
            let reach = (0.12 + 0.88 * halton(n, 3)).squareRoot()
            let spot = Spot(x: cos(angle) * reach * crown.rx, y: crown.y + sin(angle) * reach * crown.ry)
            n += 1
            if taken.allSatisfy({ hypot($0.x - spot.x, $0.y - spot.y) > gap }) { return (spot, n) }
            gap *= 0.985
        }
    }

    static func layout(_ count: Int) -> TreeLayout {
        let step = Self.step
        var nodes: [Node] = []
        func add(_ x: Double, _ y: Double, _ parent: Int) -> Int {
            nodes.append(Node(x: x, y: y, parent: parent))
            return nodes.count - 1
        }
        var last = add(0, 0, -1)
        var y = step
        while y < 0.36 {
            last = add(sin(y * 9) * 0.016, y, last)
            y += step
        }

        var branches: [Branch] = []
        var taken: [Spot] = []
        var next = 1
        for i in -Self.bare ..< count {
            if i == 0 { (taken, next) = ([], 1) }
            var spot: Spot
            (spot, next) = Self.place(taken, from: next)
            taken.append(spot)
            if i < 0 { spot = Spot(x: spot.x * 0.82, y: Self.crown.y + (spot.y - Self.crown.y) * 0.86) }

            var from = 0, best = Double.infinity
            for (index, node) in nodes.enumerated() {
                let rise = spot.y - node.y
                let cost = hypot(spot.x - node.x, rise) + max(0, 0.05 - rise) * 3 + max(0, 0.2 - node.y) * 2
                if cost < best { (from, best) = (index, cost) }
            }

            var path = [from]
            let back = nodes[from].parent >= 0 ? nodes[nodes[from].parent] : Node(x: 0, y: -1, parent: -1)
            var at = nodes[from]
            var heading = atan2(at.y - back.y, at.x - back.x)
            for n in 0 ..< 60 {
                let dx = spot.x - at.x, dy = spot.y - at.y
                let left = hypot(dx, dy)
                if left < step { break }
                let turn = atan2(dy, dx) - heading
                let bend = atan2(sin(turn), cos(turn))
                heading += bend * max(min(1, 0.2 + Double(n) * 0.09), min(1, step * 3 / left))
                heading += (chance(i * 31 + n) - 0.5) * 0.22 * min(1, left * 4)
                path.append(add(at.x + cos(heading) * step, at.y + sin(heading) * step, path.last!))
                at = nodes[path.last!]
            }
            path.append(add(spot.x, spot.y, path.last!))
            if i >= 0 { branches.append(Branch(path: path, tip: path.last!)) }
        }

        // 枝有多粗，取决于它托着多少枝：子代截面之和等于母枝
        var load = [Double](repeating: 0, count: nodes.count)
        let parents = Set(nodes.map(\.parent))
        for i in nodes.indices.reversed() {
            if !parents.contains(i) { load[i] += Self.tipRadius * Self.tipRadius }
            load[i] += 0.0000022
            if nodes[i].parent >= 0 { load[nodes[i].parent] += load[i] }
            nodes[i].r = load[i].squareRoot()
        }
        return TreeLayout(nodes: nodes, branches: branches)
    }
}

/// 固定的伪随机：同一件事每次打开都长在同一个位置。
func chance(_ n: Int) -> Double {
    let x = sin(Double(n) * 127.1 + 11.7) * 43758.5453
    return x - x.rounded(.down)
}
