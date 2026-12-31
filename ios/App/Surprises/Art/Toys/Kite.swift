import SwiftUI

struct Kite: Toy {
    private static let shapes: [(String, [P])] = [
        ("diamond", [(0, -62), (48, -10), (0, 56), (-48, -10)]),
        ("hexagon", [(0, -56), (50, -28), (50, 24), (0, 50), (-50, 24), (-50, -28)]),
        ("swallow", [(0, -52), (70, -34), (34, 4), (26, 52), (0, 26), (-26, 52), (-34, 4), (-70, -34)]),
        ("fish", [(0, -58), (46, -30), (40, 10), (14, 34), (32, 58), (-32, 58), (-14, 34), (-40, 10), (-46, -30)]),
    ]

    let shape: String, bows: Int, lean: Double, clouds: [[Double]]

    init(_ dice: inout Dice) {
        shape = dice.pick(Self.shapes.map(\.0))
        bows = Int(dice.between(4, 8))
        lean = dice.between(0.12, 0.34) * (dice.roll() > 0.5 ? 1 : -1)
        clouds = dice.some(3) { [$0.between(-90, 80), $0.between(-90, 80), $0.between(8, 14)] }
    }

    func draw(_ g: GraphicsContext, _ p: Look, _ t: Double, _ one: Image?, _ two: Image?) {
        let (a, b, c, ink, light) = (p.a, p.b, p.c, Palette.ink, Palette.light)
        let beat = t * 1.5 * p.tempo
        let x = sin(beat * 0.8) * 7, y = -36 + sin(beat) * 5, turn = lean + sin(beat * 0.8 + 0.7) * 0.08
        for (i, cloud) in clouds.enumerated() {
            let drift = cloud[0] + sin(t * 0.25 + Double(i)) * 8, (cy, r) = (cloud[1], cloud[2])
            g.fill(oval(drift, cy, r * 1.9, r * 0.8).with(oval(drift - r * 0.4, cy - r * 0.5, r * 0.9, r * 0.8)), b.blend(light, 0.78), 0.75)
        }
        // 尾巴从风筝下端一节一节地飘
        let (bx, by) = (x - sin(turn) * 52, y + cos(turn) * 52), side = lean > 0 ? -1.0 : 1
        let tail: [P] = (0 ..< 19).map { i in
            let k = Double(i) / 18
            return (bx + side * k * k * 34 + sin(beat * 1.7 - Double(i) * 0.55) * 10 * k, by + k * 74)
        }
        g.stroke(Path { $0.go(x, y); $0.bend(x - side * 50, 60, -side * 96, 104) }, ink, 1.4, 0.45)
        g.stroke(line(tail), a.blend(ink, 0.2), 2.5)
        for i in 1 ..< bows {
            let step = Int((Double(i) / Double(bows) * 17).rounded()), ribbon = [b, c, a][i % 3]
            g.moved(x: tail[step].0, y: tail[step].1, turn: sin(beat * 1.7 - Double(step) * 0.55) * 0.5) { g in
                for s in [-1.0, 1] { g.fill(polygon([(0, 0), (s * 10, -6), (s * 10, 6)]), ribbon) }
            }
        }
        g.badge(two, tail[18].0, tail[18].1, 14)
        g.moved(x: x, y: y, turn: turn) { g in
            let sail = polygon(Self.shapes.first { $0.0 == shape }!.1)
            g.stroke(sail, a.blend(light, 0.55), 6)
            g.solid(p, sail, a, pattern: true)
            g.inside(sail) { g in
                g.fill(box(-90, 4, 180, 90, 0), b, 0.85)
                g.fill(box(0, -90, 90, 180, 0), ink, 0.08)
            }
            g.stroke(line([(0, -56), (0, 50)]), c, 2.5)
            g.badge(one, 0, -6, 25)
        }
    }
}
