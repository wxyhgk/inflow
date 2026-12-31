import SwiftUI

struct Star: Toy {
    struct Dust: Encodable { let at, r, s, wait: Double, k: Int }

    let points: Int, inner: Double, tilt: Double, blush: Bool, dust: [Dust]

    init(_ dice: inout Dice) {
        points = 5 + Int(dice.roll() * 4)
        inner = dice.between(44, 54)
        tilt = dice.between(-0.35, 0.35)
        blush = dice.roll() > 0.4
        dust = dice.some(12) { Dust(at: $0.between(0, .pi * 2), r: $0.between(80, 106), s: $0.between(3, 7), wait: $0.between(0, 6), k: Int($0.roll() * 3)) }
    }

    /// 圆角的星：每个尖用一段曲线带过去
    private var body: Path {
        func spot(_ i: Int, _ r: Double) -> P {
            let turn = Double(i) / Double(points * 2) * .pi * 2
            return (sin(turn) * r, -cos(turn) * r)
        }
        return Path { q in
            for i in 0 ..< points {
                let from = spot(i * 2 - 1, inner), tip = spot(i * 2, 78 * 1.14), to = spot(i * 2 + 1, inner)
                func near(_ p: P) -> P { (p.0 + (tip.0 - p.0) * 0.72, p.1 + (tip.1 - p.1) * 0.72) }
                if i == 0 { q.move(to: at(from)) }
                q.addLine(to: at(near(from)))
                q.addQuadCurve(to: at(near(to)), control: at(tip))
                q.addLine(to: at(to))
            }
            q.closeSubpath()
        }
    }

    func draw(_ g: GraphicsContext, _ p: Look, _ t: Double, _ one: Image?, _ two: Image?) {
        let (a, b, c, light) = (p.a, p.b, p.c, Palette.light)
        func ring(_ from: Double) -> Path { line((0 ... 40).map { (cos(from + Double($0) / 40 * .pi) * 100, sin(from + Double($0) / 40 * .pi) * 27) }) }
        let angle = t * 0.8 * p.tempo, moon: P = (cos(angle) * 100, sin(angle) * 27)
        g.halo(a, 0, 0, 112, 0.4)
        for bit in dust {
            let on = 0.5 + 0.5 * sin(t * 1.8 + bit.wait), (x, y, d) = (cos(bit.at) * bit.r, sin(bit.at) * bit.r, bit.s * (0.6 + on * 0.5)), n = d * 0.28
            g.fill(polygon([(x, y - d), (x + n, y - n), (x + d, y), (x + n, y + n), (x, y + d), (x - n, y + n), (x - d, y), (x - n, y - n)]), [a, b, c][bit.k], 0.4 + on * 0.6)
        }
        g.moved(turn: tilt) { g in
            g.stroke(ring(.pi), c.blend(light, 0.2), 5)
            if moon.1 < 0 { g.badge(two, moon.0, moon.1, 14) }
        }
        g.moved(turn: sin(t * 0.9 * p.tempo) * 0.08, sx: 1 + sin(t * 2 * p.tempo) * 0.03) { g in
            let body = body
            g.stroke(body, a.blend(light, 0.5), 7)
            g.solid(p, body, a, pattern: true)
            if blush { for x in [-42.0, 42] { g.fill(oval(x, 16, 7, 4.5), b, 0.9) } }
            g.badge(one, 0, 0, 30)
        }
        g.moved(turn: tilt) { g in
            g.stroke(ring(0), c, 5)
            if moon.1 >= 0 { g.badge(two, moon.0, moon.1, 17) }
        }
        g.fill(circle(-30, -48, 4), light, 0.8)
    }
}
