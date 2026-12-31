import SwiftUI

struct TinyHouse: Toy {
    struct Flower: Encodable { let x: Double, k: Int }

    let wide: Double, tall: Double, roof: String, side: Double, tree: Double, flowers: [Flower]

    init(_ dice: inout Dice) {
        wide = dice.between(46, 58)
        tall = dice.between(66, 84)
        roof = dice.pick(["gable", "barn", "dome", "slope"])
        side = dice.roll() > 0.5 ? 1 : -1
        tree = dice.between(16, 24)
        flowers = dice.some(7) { Flower(x: $0.between(-88, 88), k: Int($0.roll() * 3)) }
    }

    func draw(_ g: GraphicsContext, _ p: Look, _ t: Double, _ one: Image?, _ two: Image?) {
        let (a, b, c, ink, light) = (p.a, p.b, p.c, Palette.ink, Palette.light)
        let (w, h) = (wide, tall), top = 84 - h, peak = top - 54
        g.ground(98, 100)
        g.solid(p, oval(0, 88, 100, 16), Palette.green.blend(light, 0.1))
        // 烟囱和一口一口的烟
        let chimney = side * w * 0.55
        for i in 0 ..< 4 {
            let k = (t * 0.2 * p.tempo + Double(i) / 4).truncatingRemainder(dividingBy: 1)
            g.fill(circle(chimney + sin(k * 5) * 7 + k * 12 * side, peak + 6 - k * 46, 4 + k * 9), b.blend(light, 0.75), (1 - k) * 0.8)
        }
        g.solid(p, box(chimney - 8, peak + 6, 16, 44, 3), b.blend(ink, 0.2))
        let trunk = -side * (w + 22)
        g.stroke(line([(trunk, 86), (trunk, 56)]), c.blend(ink, 0.5), 5)
        g.moved(x: trunk, y: 82, turn: sin(t * 1.2 * p.tempo) * 0.05) { $0.solid(p, circle(0, -38, tree), Palette.green) }
        g.solid(p, box(-w, top, w * 2, h, 6), a, pattern: true)
        let cover: Path = switch roof {
        case "gable": polygon([(-w - 12, top + 6), (0, peak), (w + 12, top + 6)])
        case "barn": polygon([(-w - 10, top + 6), (-w * 0.72, top - 30), (0, peak), (w * 0.72, top - 30), (w + 10, top + 6)])
        case "dome": Path { $0.go(-w - 10, top + 6); $0.addCurve(to: at((w + 10, top + 6)), control1: at((-w, peak - 8)), control2: at((w, peak - 8))); $0.closeSubpath() }
        default: polygon([(-w - 10, top + 6), (-side * w * 0.5, peak), (w + 10, top + 6)])
        }
        g.solid(p, cover, b)
        g.stroke(line([(-w - 10, top + 6), (w + 10, top + 6)]), b.blend(light, 0.5), 5)
        // 门、亮着灯的窗
        g.solid(p, Path { $0.go(-13, 86); $0.to(-13, 58); $0.dome(0, 58, 13); $0.to(13, 86); $0.closeSubpath() }, c)
        g.fill(circle(8, 70, 2), light)
        for x in [-w * 0.68, w * 0.68] {
            g.halo(Palette.warm, x, 62, 24, 0.55 + 0.2 * sin(t * 1.7 + x))
            g.fill(box(x - 8, 53, 16, 18, 4), Palette.warm.blend(light, 0.45))
            g.stroke(line([(x, 53), (x, 71)]), a, 2)
        }
        g.badge(one, 0, top + 14, 25)
        // 屋檐下晃着的小招牌
        g.moved(x: side * (w + 19), y: top + 4) { g in
            g.stroke(line([(-side * 19, 0), (side * 5, 0)]), ink, 3)
            g.moved(turn: sin(t * 1.9 * p.tempo) * 0.16) { g in
                g.stroke(line([(0, 0), (0, 10)]), ink, 2)
                g.badge(two, 0, 26, 15)
            }
        }
        for flower in flowers { g.fill(circle(flower.x, 92 - abs(flower.x) * 0.03, 3.4), [b, c, light][flower.k]) }
    }
}
