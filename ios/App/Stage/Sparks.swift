import SwiftUI

struct Spark {
    var x: Double, y: Double
    var vx = 0.0, vy = 0.0
    var life = 0.0
    var end: Double
    var color = 0
    var home = false // 被光球吸过去
}

struct Ring {
    var center: CGPoint
    var reach: Double
    var flat = 1.0
    var born: Double
}

/// 各幕都能用的光效。
extension Stage {
    func burst(_ at: CGPoint, count: Int, speed: Double) {
        for i in 0 ..< count {
            let angle = Double.random(in: 0 ..< .pi * 2)
            let v = speed * Double.random(in: 0.25 ... 1)
            sparks.append(Spark(x: at.x, y: at.y, vx: cos(angle) * v, vy: sin(angle) * v, end: .random(in: 0.6 ... 1.7), color: i))
        }
    }

    func ring(_ at: CGPoint, reach: Double, flat: Double = 1) {
        rings.append(Ring(center: at, reach: reach, flat: flat, born: time))
    }

    func glow(_ g: GraphicsContext, _ at: CGPoint, _ r: Double, _ opacity: Double) {
        guard r > 0, opacity > 0 else { return }
        var g = g
        g.blendMode = .plusLighter
        g.opacity = opacity
        let light = Gradient(stops: [
            .init(color: theme.orb[0], location: 0),
            .init(color: theme.glow.opacity(0.5), location: 0.18),
            .init(color: theme.glow.opacity(0.13), location: 0.5),
            .init(color: theme.glow.opacity(0), location: 1),
        ])
        g.fill(Path(ellipseIn: box(at, r)), with: .radialGradient(light, center: at, startRadius: 0, endRadius: r))
    }

    func box(_ at: CGPoint, _ r: Double) -> CGRect { CGRect(x: at.x - r, y: at.y - r, width: r * 2, height: r * 2) }

    func drawSparks(_ g: GraphicsContext, _ dt: Double) {
        if holding, !still, sparks.count < 500 {
            for i in 0 ..< 6 {
                let angle = Double.random(in: 0 ..< .pi * 2)
                let far = max(size.width, size.height) * Double.random(in: 0.25 ... 0.6)
                sparks.append(Spark(x: orb.x + cos(angle) * far, y: orb.y + sin(angle) * far, end: 2.2, color: i, home: true))
            }
        }
        var g = g
        g.blendMode = .plusLighter
        // 同色、同亮度的归成一笔，省去几百次描边
        var strokes: [Int: Path] = [:]
        let palette = theme.sparks
        for i in sparks.indices {
            sparks[i].life += dt
            var s = sparks[i]
            guard s.life <= s.end else { continue }
            if s.home {
                let dx = orb.x - s.x, dy = orb.y - s.y
                let far = hypot(dx, dy)
                if far < 34 || !holding { s.life = max(s.life, s.end - 0.18) }
                let pull = 5.5 / max(0.4, far / 260)
                s.vx = (s.vx + (dx * pull - dy * 2.6) * dt) * exp(-dt * 2.4)
                s.vy = (s.vy + (dy * pull + dx * 2.6) * dt) * exp(-dt * 2.4)
            } else {
                s.vx *= exp(-dt * 2)
                s.vy = (s.vy + 130 * dt) * exp(-dt * 1.6)
            }
            let start = CGPoint(x: s.x - s.vx * 0.012, y: s.y - s.vy * 0.012)
            s.x += s.vx * dt
            s.y += s.vy * dt
            sparks[i] = s
            let alpha = Int((min(1, s.life * 4) * unit((s.end - s.life) / 0.5) * 5).rounded())
            guard alpha > 0 else { continue }
            var path = strokes[(s.color % palette.count) * 8 + alpha] ?? Path()
            path.move(to: start)
            path.addLine(to: CGPoint(x: s.x + 0.5, y: s.y + 0.5))
            strokes[(s.color % palette.count) * 8 + alpha] = path
        }
        sparks.removeAll { $0.life > $0.end }
        for (key, path) in strokes {
            g.stroke(path, with: .color(palette[key / 8].opacity(Double(key % 8) / 5)), style: StrokeStyle(lineWidth: 1.6, lineCap: .round))
        }

        for ring in rings {
            let p = (time - ring.born) / 1.3
            guard p < 1 else { continue }
            let reach = ring.reach * (1 - pow(1 - p, 3))
            let rect = CGRect(x: ring.center.x - reach, y: ring.center.y - reach * ring.flat, width: reach * 2, height: reach * 2 * ring.flat)
            g.stroke(Path(ellipseIn: rect), with: .color(theme.accent.opacity(pow(1 - p, 2) * 0.8)), lineWidth: mix(3.5, 0.5, p))
        }
        rings.removeAll { time - $0.born >= 1.3 }
    }
}
