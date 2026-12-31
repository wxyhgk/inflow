import SwiftUI

/// 包好的盒子，和拆开的那一下：先一缩，盖子弹飞，小物带着弹性长出来
enum Wrapping {
    static let opening = 2.2 // 拆开一共几秒
    static let pop = 0.62 // 盖子弹开的那一刻

    private static func span(_ t: Double, _ from: Double, _ to: Double) -> Double { min(1, max(0, (t - from) / (to - from))) }
    /// 弹簧：冲过头，再晃回来
    private static func springy(_ t: Double) -> Double { t <= 0 ? 0 : 1 - exp(-5.2 * t) * cos(10.5 * t) }
    static func growth(_ t: Double) -> Double { springy((t - pop - 0.06) / 1.15) }

    /// shake 是晃的幅度；since 是拆开了几秒，没拆是空的
    static func draw(_ g: GraphicsContext, _ p: Look, t: Double, shake: Double, since: Double?) {
        let go = since ?? 0
        guard go <= opening else { return }
        let press = since == nil ? 0 : sin(span(go, 0, pop) * .pi) * 0.16 * (0.7 + 0.3 * sin(go * 26))
        let turn = sin(t * 11) * 0.05 * shake + (since == nil || go > pop ? 0 : sin(go * 34) * 0.07 * span(go, 0, 0.3))
        let off = span(go, pop, pop + 0.9), fold = springy((go - pop) / 1.1), gone = 1 - span(go, pop + 0.55, pop + 1.05)
        if go > pop { burst(g, p, go - pop) }
        g.moved(y: 92, turn: turn, sx: 1 + press * 0.7, sy: 1 - press) { g in
            g.moved(sy: max(0.01, gone)) { walls($0, p, fold) }
            guard off < 1 else { return }
            // 盖子飞走
            g.moved(x: off * 74, y: -off * 150 + off * off * 90, turn: off * 2.1, sx: 1 - off * off) { g in
                g.solid(p, box(-66, -110, 132, 28, 7), p.a.blend(Palette.light, 0.12))
                g.fill(box(-11, -110, 22, 28, 0), p.b)
                bow(g, p, -112)
            }
        }
    }

    private static func bow(_ g: GraphicsContext, _ p: Look, _ y: Double) {
        for s in [-1.0, 1] {
            g.solid(p, Path { q in
                q.go(0, y)
                q.addCurve(to: at((s * 40, y - 8)), control1: at((s * 14, y - 34)), control2: at((s * 48, y - 30)))
                q.addCurve(to: at((0, y)), control1: at((s * 34, y + 6)), control2: at((s * 12, y + 4)))
            }, p.b)
            g.fill(polygon([(0, y), (s * 24, y + 20), (s * 12, y + 22)]), p.b.blend(Palette.ink, 0.15))
        }
        g.fill(circle(0, y, 7.5), p.b.blend(Palette.light, 0.25))
    }

    private static func walls(_ g: GraphicsContext, _ p: Look, _ fold: Double) {
        if fold <= 0 { g.ground(4, 76) }
        // 侧面往两边倒下去
        if fold > 0 {
            for s in [-1.0, 1] {
                g.moved(x: s * 58, turn: s * min(1.5, fold * 1.5)) { $0.solid(p, box(s > 0 ? 0 : -6, -56, 6, 56, 2), p.a.blend(Palette.ink, 0.2)) }
            }
        }
        g.moved(sy: fold > 0 ? max(0.04, 1 - fold) : 1) { g in
            let front = box(-58, -84, 116, 84, 8)
            g.solid(p, front, p.a, pattern: true)
            g.inside(front) { $0.fill(box(-11, -84, 22, 84, 0), p.b) }
        }
    }

    private static func burst(_ g: GraphicsContext, _ p: Look, _ t: Double) {
        g.halo(Palette.warm, 0, 20, 40 + t * 90, max(0, 0.8 - t))
        let life = t / 1.6, fade = 1 - pow(life, 3), out = 1 - exp(-t * 3)
        guard life <= 1 else { return }
        for (k, bit) in p.confetti.enumerated() {
            let ink = Ink(Palette.hues[k % Palette.hues.count])
            g.moved(x: cos(bit.angle) * bit.speed * out, y: 20 + sin(bit.angle) * bit.speed * out + 70 * t * t, turn: bit.spin * t * .pi * 2) { g in
                g.fill(k % 3 == 0 ? circle(0, 0, bit.size * 0.7) : box(-bit.size, -bit.size * 0.45, bit.size * 2, bit.size * 0.9, 1.5), ink, fade)
            }
        }
    }
}
