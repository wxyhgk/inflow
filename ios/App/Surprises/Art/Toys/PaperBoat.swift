import SwiftUI

struct PaperBoat: Toy {
    struct Bird: Encodable { let x, y, s: Double }

    let mast: Double, hull: Double, flag: String, birds: [Bird]

    init(_ dice: inout Dice) {
        mast = dice.between(76, 96)
        hull = dice.between(74, 90)
        flag = dice.pick(["pennant", "swallow", "square"])
        birds = dice.some(2 + Int(dice.roll() * 3)) { Bird(x: $0.between(-90, 90), y: $0.between(-100, -62), s: $0.between(5, 9)) }
    }

    func draw(_ g: GraphicsContext, _ p: Look, _ t: Double, _ one: Image?, _ two: Image?) {
        let (a, b, c, ink, light) = (p.a, p.b, p.c, Palette.ink, Palette.light)
        func wave(_ x: Double, _ k: Double) -> Double { sin(x * 0.045 + t * 1.4 * p.tempo + k * 1.8) * 5 }
        func sea(_ y: Double, _ k: Double) -> Path {
            polygon([(-108, 100)] + stride(from: -108.0, through: 108, by: 6).map { ($0, y + wave($0, k)) } + [(108, 100)])
        }
        let pond = oval(0, 40, 108, 58)
        g.halo(Palette.warm.blend(light, 0.4), 68, -70, 50, 0.6)
        g.fill(circle(68, -70, 15), Palette.warm)
        for (i, bird) in birds.enumerated() {
            let (x, y, s) = (bird.x, bird.y, bird.s), flap = sin(t * 5 + Double(i) * 2) * s * 0.4
            g.stroke(Path { $0.go(x - s, y - flap); $0.bend(x - s * 0.4, y - s * 0.5, x, y); $0.bend(x + s * 0.4, y - s * 0.5, x + s, y - flap) }, ink, 2, 0.6)
        }
        g.inside(pond) { $0.fill(sea(48, 0), b.blend(ink, 0.12)) }
        g.moved(y: wave(0, 0.5), turn: sin(t * 1.4 * p.tempo + 0.6) * 0.07) { g in
            let (w, m) = (hull, mast), y = 8 - m, wag = sin(t * 4) * 3
            g.stroke(line([(0, 20), (0, 8 - m)]), ink, 3)
            let cloth: [P] = switch flag {
            case "pennant": [(0, y), (30, y + 9 + wag), (0, y + 18)]
            case "swallow": [(0, y), (32, y + wag), (23, y + 9 + wag), (32, y + 18 + wag), (0, y + 18)]
            default: [(0, y), (27, y + wag), (27, y + 17 + wag), (0, y + 17)]
            }
            g.fill(polygon(cloth), c)
            // 折纸的两面，一明一暗
            g.solid(p, polygon([(0, 26 - m), (w * 0.62, 24), (-w * 0.62, 24)]), a.blend(light, 0.72), shade: 0.12)
            g.fill(polygon([(0, 26 - m), (w * 0.62, 24), (0, 24)]), a, 0.14)
            g.badge(one, 0, -8, 22)
            let rim: [P] = [(-w, 14), (-w * 0.3, 24), (w * 0.3, 24), (w, 14)]
            g.solid(p, polygon(rim + [(w * 0.58, 64), (-w * 0.58, 64)]), a, pattern: true)
            g.stroke(line(rim), a.blend(light, 0.6), 3)
            g.badge(two, 0, 43, 14)
        }
        g.inside(pond) { g in
            g.fill(sea(62, 1), b, 0.92)
            g.fill(sea(78, 2), b.blend(light, 0.3), 0.92)
        }
    }
}
