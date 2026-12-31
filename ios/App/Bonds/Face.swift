import SwiftUI

/// 头像：名字的最后一个字，配上自己的颜色
struct Face: View {
    let user: Person
    var size = 32.0

    var body: some View {
        Text(user.letter)
            .font(.system(size: size * 0.44, weight: .semibold))
            .foregroundStyle(user.ink)
            .frame(width: size, height: size)
            .background(user.fill, in: .circle)
            .accessibilityHidden(true)
    }
}

extension Person {
    var letter: String { String(display_name.suffix(1)) }
    var fill: Color { Color(tone: Bond.tone(avatar_hue ?? 0), saturation: 0.72, light: 0.62) }
    var ink: Color { Color(tone: Bond.tone(avatar_hue ?? 0), saturation: 0.6, light: 0.12) }
}

private extension Color {
    /// 网页用的 HSL
    init(tone: Int, saturation s: Double, light l: Double) {
        let v = l + s * min(l, 1 - l)
        self.init(hue: Double(tone) / 360, saturation: v == 0 ? 0 : 2 * (1 - l / v), brightness: v)
    }
}

/// 画面里每件事旁边的小圆点：谁的。哪种形式都能用
final class Badges: Layer {
    var people: [Int: Person] = [:] // 哪件事是谁的

    func draw(_ g: GraphicsContext, _ stage: Stage, _ dt: Double) {
        for (index, lamp) in stage.lamps.enumerated() {
            guard let who = people[lamp.id] else { continue }
            let spot = stage.form.spot(index, stage)
            let r = min(13, max(9, spot.radius * 0.6))
            let at = CGPoint(x: spot.center.x + spot.radius * 0.72, y: spot.center.y - spot.radius * 0.72)
            func disc(_ r: Double) -> Path { Path(ellipseIn: CGRect(x: at.x - r, y: at.y - r, width: r * 2, height: r * 2)) }
            g.fill(disc(r + 1.5), with: .color(who.ink))
            g.fill(disc(r), with: .color(who.fill))
            g.draw(Text(who.letter).font(.system(size: r * 1.1, weight: .semibold)).foregroundStyle(who.ink), at: at)
        }
    }
}
