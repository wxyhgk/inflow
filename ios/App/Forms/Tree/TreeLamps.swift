import SwiftUI

struct TreeLamps: Layer {
    let form: TreeForm

    func draw(_ g: GraphicsContext, _ stage: Stage, _ dt: Double) {
        for (index, lamp) in stage.lamps.enumerated() { hang(g, stage, lamp, index, 1) }
        if let show = stage.show { hang(g, stage, show.lamp, stage.lamps.count, show.open) }
    }

    private func hang(_ g: GraphicsContext, _ stage: Stage, _ lamp: Lamp, _ index: Int, _ open: Double) {
        guard open > 0 else { return }
        let (center, top, swing) = form.hang(index, stage)
        let r = form.lampSize * stage.scale * open
        var cord = Path()
        cord.move(to: top)
        cord.addLine(to: center)
        g.stroke(cord, with: .color(stage.theme.bark), lineWidth: 1.5)
        let beat = stage.still ? 1 : 0.86 + 0.14 * sin(stage.time * 1.6 + Double(index) * 2.3)
        stage.glow(g, center, r * 2.6, 0.55 * beat * unit(open))
        var g = g
        g.translateBy(x: center.x, y: center.y)
        g.rotate(by: .radians(-swing))
        let box = CGRect(x: -r * 1.09, y: -r * 1.09, width: r * 2.18, height: r * 2.18)
        if let fade = stage.fades[lamp.id] {
            g.draw(Image(stage.theme.icon(fade.from)), in: box)
            g.opacity = smooth((stage.time - fade.since) / 0.7)
        }
        g.draw(Image(stage.theme.icon(lamp.icon)), in: box)
    }
}
