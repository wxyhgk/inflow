import SwiftUI

struct Lantern: Toy {
    let profile: String, wide: Double, tall: Double, ribs: Int, strands: Int

    init(_ dice: inout Dice) {
        profile = dice.pick(["round", "drum", "gourd", "drop"])
        wide = dice.between(50, 68)
        tall = dice.between(88, 112)
        ribs = Int(dice.between(3, 7))
        strands = Int(dice.between(4, 9))
    }

    /// 从上到下，半边有多宽
    private func half(_ v: Double) -> Double {
        wide * {
            switch profile {
            case "round": pow(sin(.pi * (0.1 + v * 0.8)), 0.7)
            case "drum": 0.78 + 0.22 * sin(.pi * v)
            case "gourd": 0.62 + 0.38 * cos((v - 0.68) * .pi * 1.9)
            default: pow(sin(.pi * (0.08 + pow(v, 1.5) * 0.8)), 0.8)
            }
        }()
    }

    func draw(_ g: GraphicsContext, _ p: Look, _ t: Double, _ one: Image?, _ two: Image?) {
        let (a, b, c, ink) = (p.a, p.b, p.c, Palette.ink)
        func down(_ v: Double) -> Double { -78 + v * tall }
        let steps = (0 ... 24).map { Double($0) / 24 }
        let body = polygon(steps.map { (half($0), down($0)) } + steps.reversed().map { (-half($0), down($0)) })
        let swing = sin(t * 1.5 * p.tempo) * 0.09
        g.moved(y: -112, turn: swing) { g in
            g.moved(y: 112) { g in
                let low = down(1)
                g.halo(a, 0, down(0.5), 88, 0.4 + 0.1 * sin(t * 2.2))
                g.stroke(line([(0, -112), (0, -84)]), ink, 3)
                g.solid(p, body, a, pattern: true)
                g.inside(body) { g in
                    g.halo(b.blend(Palette.light, 0.6), 0, down(0.55), wide * 1.1, 0.5 + 0.16 * sin(t * 2.2))
                    for i in 1 ... ribs {
                        let k = Double(i) / Double(ribs + 1) * 2 - 1
                        g.stroke(line(steps.map { (half($0) * k, down($0)) }), a.blend(ink, 0.3), 1.6, 0.6)
                    }
                }
                g.solid(p, box(-half(0) * 0.9 - 4, -88, half(0) * 1.8 + 8, 13, 5), c)
                g.solid(p, box(-half(1) * 0.9 - 4, low - 3, half(1) * 1.8 + 8, 13, 5), c)
                g.badge(one, 0, down(0.5), min(34, wide * 0.56))
                g.moved(y: low + 8, turn: -swing * 1.6) { g in
                    g.stroke(line([(0, 0), (0, 16)]), c, 3)
                    for i in 0 ..< strands {
                        let k = Double(i) / Double(strands - 1) * 2 - 1
                        g.stroke(line([(k * 7, 30), (k * 13 + sin(t * 2 + Double(i)) * 2, 64)]), i % 2 == 0 ? c : b, 3)
                    }
                    g.badge(two, 0, 26, 14)
                    g.fill(box(-10, 40, 20, 5, 2), c)
                }
            }
        }
    }
}
