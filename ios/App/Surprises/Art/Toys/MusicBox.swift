import SwiftUI

struct MusicBox: Toy {
    struct Note: Encodable { let x, wait, turn: Double, twin: Bool }

    let wide: Double, tall: Double, corner: Double, lid: String, notes: [Note]

    init(_ dice: inout Dice) {
        wide = dice.between(58, 74)
        tall = dice.between(48, 62)
        corner = dice.between(4, 16)
        lid = dice.pick(["flat", "arch", "peak"])
        notes = dice.some(5) { Note(x: $0.between(-62, 62), wait: $0.roll(), turn: $0.between(-0.3, 0.3), twin: $0.roll() > 0.5) }
    }

    func draw(_ g: GraphicsContext, _ p: Look, _ t: Double, _ one: Image?, _ two: Image?) {
        let (a, b, c, ink) = (p.a, p.b, p.c, Palette.ink)
        let (w, h) = (wide, tall), top = 92 - h, back = top - 62
        g.ground(96, w * 1.15)
        // 掀开的盖子
        let cover: Path = switch lid {
        case "flat": box(-w, back, w * 2, 64, corner)
        case "arch": Path { $0.go(-w, top); $0.to(-w, back + 24); $0.bend(0, back - 26, w, back + 24); $0.to(w, top); $0.closeSubpath() }
        default: polygon([(-w, top), (-w, back + 18), (0, back - 12), (w, back + 18), (w, top)])
        }
        g.solid(p, cover, a.blend(ink, 0.28), shade: 0.1)
        g.moved(y: top * 0.12, sx: 0.86, sy: 0.88) { $0.fill(cover, b.blend(Palette.light, 0.35)) }
        // 转着的小圆牌
        g.halo(Palette.light, 0, top - 36, 52, 0.7)
        g.stroke(line([(0, top + 6), (0, top - 14)]), c, 4)
        let spin = t * 1.3 * p.tempo
        g.moved(y: top - 40 + sin(spin * 2) * 2, sx: max(0.08, abs(cos(spin))), sy: 1) { $0.badge(one, 0, 0, 29) }
        g.solid(p, box(-w, top, w * 2, h, corner), a, pattern: true)
        g.fill(box(-w - 4, top - 4, w * 2 + 8, 11, 5), c)
        g.badge(two, 0, top + h * 0.56, min(20, h * 0.32))
        // 发条
        g.moved(x: w + 6, y: top + h * 0.52) { g in
            g.stroke(line([(-6, 0), (6, 0)]), c.blend(ink, 0.3), 5)
            let wing = 5 + 7 * abs(sin(spin))
            g.fill(oval(12, -wing, 5, wing * 0.8), c)
            g.fill(oval(12, wing, 5, wing * 0.8), c)
            g.fill(circle(12, 0, 3.5), c.blend(ink, 0.3))
        }
        for (i, note) in notes.enumerated() {
            let k = (t * 0.22 * p.tempo + note.wait).truncatingRemainder(dividingBy: 1), color = [a, b, c][i % 3], alpha = sin(k * .pi)
            g.moved(x: note.x + sin(k * 7 + Double(i)) * 7, y: top - 18 - k * 78, turn: note.turn) { g in
                g.fill(oval(0, 0, 6, 4.6), color, alpha)
                g.stroke(line([(5, -1), (5, -20)]), color, 2.4, alpha)
                if note.twin {
                    g.fill(oval(15, -3, 6, 4.6), color, alpha)
                    g.stroke(line([(5, -20), (20, -23), (20, -4)]), color, 2.4, alpha)
                } else {
                    g.stroke(line([(5, -20), (13, -14)]), color, 2.4, alpha)
                }
            }
        }
    }
}
