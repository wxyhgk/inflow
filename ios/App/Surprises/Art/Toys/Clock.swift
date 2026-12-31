import SwiftUI

struct Clock: Toy {
    let body: String, ears: String, hour: Double, ticks: Int

    init(_ dice: inout Dice) {
        body = dice.pick(["cabin", "round", "arch", "tower"])
        ears = dice.pick(["bells", "cat", "leaf"])
        hour = dice.between(0, 12)
        ticks = dice.pick([4, 12])
    }

    func draw(_ g: GraphicsContext, _ p: Look, _ t: Double, _ one: Image?, _ two: Image?) {
        let (a, b, c, ink) = (p.a, p.b, p.c, Palette.ink)
        g.ground(98, 62)
        // 头上的一对
        for s in [-1.0, 1] {
            let ring = sin(t * 9) * 0.05 * max(0, sin(t * 0.8 * p.tempo))
            g.moved(x: s * 34, y: -76, turn: s * 0.5 + ring) { g in
                switch ears {
                case "bells":
                    g.solid(p, Path { $0.dome(0, 0, 19); $0.closeSubpath() }, c)
                    g.fill(circle(0, -20, 4), c.blend(ink, 0.3))
                case "cat": g.solid(p, polygon([(-17, 6), (0, -28), (17, 6)]), a)
                default: g.solid(p, Path { $0.go(0, 6); $0.bend(-20, -14, 0, -32); $0.bend(20, -14, 0, 6) }, Palette.green)
                }
            }
        }
        let shape: Path = switch body {
        case "cabin": polygon([(-60, -40), (0, -92), (60, -40), (60, 94), (-60, 94)])
        case "round": circle(0, -20, 66).with(box(-38, 20, 76, 74, 14))
        case "arch": Path { $0.go(-62, 94); $0.to(-62, -24); $0.dome(0, -24, 62); $0.to(62, 94); $0.closeSubpath() }
        default: box(-56, -84, 112, 178, 22)
        }
        g.solid(p, shape, a, pattern: true)
        // 钟摆：一件事在下面晃
        g.fill(box(-31, 34, 62, 54, 12), a.blend(ink, 0.55))
        g.moved(y: 26, turn: sin(t * 2.4 * p.tempo) * 0.3) { g in
            g.stroke(line([(0, 0), (0, 32)]), c, 3.5)
            g.badge(two, 0, 40, 13.5)
        }
        g.fill(circle(0, -20, 52), b)
        g.fill(circle(0, -20, 45), Palette.light)
        for i in 0 ..< ticks {
            let turn = Double(i) / Double(ticks) * .pi * 2
            g.fill(circle(sin(turn) * 39, -20 - cos(turn) * 39, i % 3 == 0 ? 3 : 1.8), ink, 0.75)
        }
        g.badge(one, 0, -20, 24)
        let minute = t * 0.5 * p.tempo + hour
        func hand(_ turn: Double, _ long: Double, _ width: Double) {
            g.moved(y: -20, turn: turn) { g in
                g.stroke(line([(0, 6), (0, -long)]), Palette.light, width + 3)
                g.stroke(line([(0, 6), (0, -long)]), ink, width)
            }
        }
        hand(minute / 12 + hour, 23, 5)
        hand(minute, 36, 3.5)
        g.fill(circle(0, -20, 5), c)
    }
}
