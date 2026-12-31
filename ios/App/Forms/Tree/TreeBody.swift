import SwiftUI

/// 枝干和叶子。
struct TreeBody: Layer {
    let form: TreeForm

    func draw(_ g: GraphicsContext, _ stage: Stage, _ dt: Double) {
        let (nodes, old, theme) = (form.layout.nodes, form.before.nodes, stage.theme)
        let grown = stage.show?.grown ?? 1
        var birth: [Int: Double] = [:]
        if stage.show != nil, let fresh = form.layout.branches.last?.path {
            for (i, node) in fresh.enumerated().dropFirst() { birth[node] = Double(i) / Double(fresh.count) }
        }
        let spots = nodes.map { form.at($0, stage) }
        // 树干的圆头不露到地面以下
        var g = g
        g.clip(to: Path(CGRect(x: 0, y: 0, width: stage.size.width, height: stage.ground.y + 6)))

        // 粗细相近的归成一笔
        var strokes: [Int: Path] = [:]
        for (index, node) in nodes.enumerated() where node.parent >= 0 {
            let born = birth[index]
            if let born, born > grown { continue }
            let r = index < old.count ? mix(old[index].r, node.r, grown) : node.r * unit((grown - (born ?? 0)) * 4)
            let width = Int((max(1.2, r * 2 * stage.scale) * 2).rounded())
            strokes[width, default: Path()].move(to: spots[node.parent])
            strokes[width, default: Path()].addLine(to: spots[index])
        }
        for (width, path) in strokes {
            g.stroke(path, with: .color(theme.bark), style: StrokeStyle(lineWidth: Double(width) / 2, lineCap: .round))
        }

        // 树根向两侧铺开
        let foot = nodes[0].r * stage.scale, root = stage.ground
        var base = Path()
        base.move(to: CGPoint(x: root.x - foot * 3.2, y: root.y + 6))
        base.addQuadCurve(to: CGPoint(x: root.x - foot * 0.8, y: root.y - foot * 3), control: CGPoint(x: root.x - foot * 0.9, y: root.y))
        base.addLine(to: CGPoint(x: root.x + foot * 0.8, y: root.y - foot * 3))
        base.addQuadCurve(to: CGPoint(x: root.x + foot * 3.2, y: root.y + 6), control: CGPoint(x: root.x + foot * 0.9, y: root.y))
        g.fill(base, with: .color(theme.bark))

        var leaves = [Path](repeating: Path(), count: theme.leaves.count)
        for (index, node) in nodes.enumerated() where node.y >= 0.3 && node.r <= 0.02 {
            let born = birth[index]
            if let born, grown < born + 0.1 { continue }
            let open = born.map { outBack(unit((grown - $0 - 0.1) * 3)) } ?? 1
            for k in 0 ..< 2 {
                let luck = chance(index * 7 + k * 3)
                if luck < 0.24 { continue }
                let sway = stage.still ? 0 : sin(stage.time * 1.1 + Double(index)) * 0.1
                let angle = -Double.pi / 2 + (k == 1 ? 1 : -1) * (0.5 + luck * 1.1) + sway
                let length = stage.scale * (0.02 + luck * 0.018) * open
                let along = CGVector(dx: cos(angle), dy: sin(angle))
                func point(_ a: Double, _ b: Double) -> CGPoint {
                    CGPoint(x: spots[index].x + (along.dx * a - along.dy * b) * length, y: spots[index].y + (along.dy * a + along.dx * b) * length)
                }
                let tone = luck > 0.86 ? 2 : luck > 0.62 ? 1 : 0
                leaves[tone].move(to: spots[index])
                leaves[tone].addQuadCurve(to: point(1, 0), control: point(0.45, -0.42))
                leaves[tone].addQuadCurve(to: spots[index], control: point(0.45, 0.42))
            }
        }
        for (path, color) in zip(leaves, theme.leaves) { g.fill(path, with: .color(color)) }
    }
}
