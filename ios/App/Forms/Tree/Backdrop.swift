import SwiftUI

/// 天、日轮和远山
struct Backdrop: Layer {
    func draw(_ g: GraphicsContext, _ stage: Stage, _ dt: Double) {
        let (theme, size) = (stage.theme, stage.size)
        let all = Path(CGRect(origin: .zero, size: size))
        g.fill(all, with: .linearGradient(Gradient(stops: theme.sky), startPoint: .zero, endPoint: CGPoint(x: 0, y: size.height)))
        let sun = CGPoint(x: size.width / 2, y: size.height * 0.66)
        let light = Gradient(stops: [
            .init(color: theme.sunlight.opacity(0.62), location: 0),
            .init(color: theme.sunlight.opacity(0.2), location: 0.42),
            .init(color: theme.sunlight.opacity(0), location: 1),
        ])
        g.fill(all, with: .radialGradient(light, center: sun, startRadius: 0, endRadius: size.width * 0.85))
        g.fill(Path(ellipseIn: stage.box(sun, size.width * 0.105)), with: .color(theme.sun))

        for (k, color) in theme.ridges.enumerated() {
            let depth = Double(k)
            let base = size.height * (0.735 + depth * 0.052)
            var ridge = Path()
            ridge.move(to: CGPoint(x: 0, y: size.height))
            for x in stride(from: 0, through: size.width + 6, by: 6) {
                let u = x / size.width * (3.1 - depth * 0.3) + depth * 2.1
                let wave = sin(u) * 0.55 + sin(u * 2.3 + 1.2) * 0.28 + sin(u * 5.1 + depth) * 0.1
                ridge.addLine(to: CGPoint(x: x, y: base - wave * size.height * 0.014))
            }
            ridge.addLine(to: CGPoint(x: size.width + 6, y: size.height))
            g.fill(ridge, with: .color(color))
        }
    }
}
