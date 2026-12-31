import SwiftUI

struct SnowGlobe: Toy {
    struct Tree: Encodable { let x, h: Double }
    struct Flake: Encodable { let x, y, r, v, sway: Double }

    let base: String, low: Double, trees: [Tree], flakes: [Flake]

    init(_ dice: inout Dice) {
        base = dice.pick(["wide", "bell", "drum"])
        low = dice.between(20, 32)
        trees = dice.some(2 + Int(dice.roll() * 4)) { Tree(x: $0.between(-58, 58), h: $0.between(20, 38)) }
        flakes = dice.some(46) { Flake(x: $0.between(-72, 72), y: $0.roll(), r: $0.between(1.2, 3.2), v: $0.between(0.05, 0.13), sway: $0.between(0, 6)) }
    }

    func draw(_ g: GraphicsContext, _ p: Look, _ t: Double, _ one: Image?, _ two: Image?) {
        let (a, b, c, ink, light) = (p.a, p.b, p.c, Palette.ink, Palette.light)
        let glass = circle(0, -20, 76)
        g.ground(98, 72)
        g.halo(b, 0, -20, 104, 0.3)
        g.fill(glass, b.blend(light, 0.55))
        g.inside(glass) { g in
            g.halo(light, -10, -50, 80, 0.8)
            for tree in trees {
                for k in 0 ..< 3 {
                    let (x, h, k) = (tree.x, tree.h, Double(k)), foot = 34 - k * h * 0.28, half = h * (0.42 - k * 0.09)
                    g.fill(polygon([(x - half, foot), (x + half, foot), (x, foot - h * 0.55)]), c.blend(ink, 0.12 * (3 - k)))
                }
            }
            g.badge(one, 0, -12 + sin(t * 1.1 * p.tempo) * 2, 36)
            g.fill(oval(-14, 52, 78, low), light)
            g.fill(oval(36, 58, 60, low), b.blend(light, 0.8))
            g.fill(Path { q in
                for flake in flakes {
                    let k = (flake.y + t * flake.v * p.tempo).truncatingRemainder(dividingBy: 1)
                    q.addPath(circle(flake.x + sin(t * 0.9 + flake.sway * 3) * flake.sway, -100 + k * 158, flake.r))
                }
            }, light, 0.95)
        }
        g.stroke(glass, light, 3, 0.85)
        g.stroke(Path { $0.addArc(center: at((0, -20)), radius: 65, startAngle: .radians(.pi * 1.08), endAngle: .radians(.pi * 1.42), clockwise: false) }, light, 7, 0.75)
        g.fill(circle(-32, -72, 4), light, 0.85)
        let foot: Path = switch base {
        case "wide": polygon([(-54, 48), (54, 48), (68, 96), (-68, 96)])
        case "bell": Path { $0.go(-50, 48); $0.bend(-52, 84, -74, 96); $0.to(74, 96); $0.bend(52, 84, 50, 48); $0.closeSubpath() }
        default: box(-60, 48, 120, 48, 14)
        }
        g.solid(p, foot, a, pattern: true)
        g.fill(box(-58, 43, 116, 11, 5), c)
        g.badge(two, 0, 76, 15)
    }
}
