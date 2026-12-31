import SwiftUI

/// 画小物共用的笔法。坐标以中心为 (0, 0)，大约在 ±110 以内。
typealias P = (Double, Double)

func at(_ p: P) -> CGPoint { CGPoint(x: p.0, y: p.1) }

func line(_ points: [P]) -> Path { Path { $0.addLines(points.map(at)) } }
func polygon(_ points: [P]) -> Path { Path { $0.addLines(points.map(at)); $0.closeSubpath() } }
func circle(_ x: Double, _ y: Double, _ r: Double) -> Path { oval(x, y, r, r) }
func oval(_ x: Double, _ y: Double, _ a: Double, _ b: Double) -> Path { Path(ellipseIn: CGRect(x: x - a, y: y - b, width: a * 2, height: b * 2)) }
func box(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ r: Double = 6) -> Path {
    Path(roundedRect: CGRect(x: x, y: y, width: w, height: h), cornerRadius: min(r, min(w, h) / 2), style: .continuous)
}

extension Path {
    /// 两块叠在一起，当一块来画
    func with(_ other: Path) -> Path { Path { $0.addPath(self); $0.addPath(other) } }
    mutating func go(_ x: Double, _ y: Double) { move(to: at((x, y))) }
    mutating func to(_ x: Double, _ y: Double) { addLine(to: at((x, y))) }
    mutating func bend(_ cx: Double, _ cy: Double, _ x: Double, _ y: Double) { addQuadCurve(to: at((x, y)), control: at((cx, cy))) }
    /// 从左边绕过上面到右边的半圆
    mutating func dome(_ x: Double, _ y: Double, _ r: Double) {
        addArc(center: at((x, y)), radius: r, startAngle: .radians(.pi), endAngle: .radians(.pi * 2), clockwise: false)
    }
}

extension GraphicsContext {
    func fill(_ path: Path, _ ink: Ink, _ alpha: Double = 1) { fill(path, with: .color(ink.color(alpha))) }

    func stroke(_ path: Path, _ ink: Ink, _ width: Double, _ alpha: Double = 1) {
        stroke(path, with: .color(ink.color(alpha)), style: StrokeStyle(lineWidth: width, lineCap: .round, lineJoin: .round))
    }

    func inside(_ path: Path, _ draw: (GraphicsContext) -> Void) {
        var g = self
        g.clip(to: path)
        draw(g)
    }

    func moved(x: Double = 0, y: Double = 0, turn: Double = 0, sx: Double = 1, sy: Double? = nil, _ draw: (GraphicsContext) -> Void) {
        var g = self
        g.translateBy(x: x, y: y)
        g.rotate(by: .radians(turn))
        g.scaleBy(x: sx, y: sy ?? sx)
        draw(g)
    }

    /// 一块带纹样、有明暗的面
    func solid(_ p: Look, _ path: Path, _ ink: Ink, pattern: Bool = false, shade: Double = 0.2) {
        fill(path, ink)
        inside(path) { g in
            if pattern { g.moved(turn: p.angle) { p.pattern.draw($0, p.marks, ink.blend(Palette.light, 0.42), p.size) } }
            let light = Gradient(stops: [
                .init(color: Palette.light.color(0.25), location: 0), .init(color: Palette.light.color(0), location: 0.4),
                .init(color: Palette.ink.color(0), location: 0.5), .init(color: Palette.ink.color(shade), location: 1),
            ])
            g.fill(Path(CGRect(x: -160, y: -160, width: 320, height: 320)), with: .linearGradient(light, startPoint: at((-90, -60)), endPoint: at((90, 80))))
        }
    }

    /// 把一件事的图标嵌进去。图标本身是圆的，四周留了一点边
    func badge(_ image: Image?, _ x: Double, _ y: Double, _ r: Double) {
        fill(circle(x, y + r * 0.08, r * 1.12), Palette.ink, 0.16)
        fill(circle(x, y, r * 1.1), Palette.light)
        guard let image else { return }
        let size = r * 96 / 44
        draw(image, in: CGRect(x: x - size / 2, y: y - size / 2, width: size, height: size))
    }

    func ground(_ y: Double, _ w: Double) { fill(oval(0, y, w, w * 0.14), Palette.ink, 0.16) }

    func halo(_ ink: Ink, _ x: Double, _ y: Double, _ r: Double, _ alpha: Double) {
        let light = Gradient(colors: [ink.color(alpha), ink.color(0)])
        fill(circle(x, y, r), with: .radialGradient(light, center: at((x, y)), startRadius: 0, endRadius: r))
    }
}

/// 纹样，铺满 ±130，画的时候再裁出形状。顺序和网页一致
enum Pattern: String, CaseIterable {
    case dots, stripes, checks, waves, scales, petals

    private static let reach = 130.0

    private static func grid(_ dx: Double, _ dy: Double, shift: Double, _ each: (Double, Double) -> Void) {
        for (row, y) in stride(from: -reach, to: reach, by: dy).enumerated() {
            for x in stride(from: -reach + (row % 2 == 0 ? 0 : shift), to: reach, by: dx) { each(x, y) }
        }
    }

    func path(_ size: Double) -> Path {
        let reach = Self.reach
        return Path { q in
            switch self {
            case .dots:
                Self.grid(size, size, shift: size * 0.5) { q.addPath(circle($0, $1, size * 0.2)) }
            case .stripes:
                for x in stride(from: -reach, to: reach, by: size) { q.addRect(CGRect(x: x, y: -reach, width: size * 0.45, height: reach * 2)) }
            case .checks:
                let s = size * 0.8
                Self.grid(s * 2, s, shift: s) { q.addRect(CGRect(x: $0, y: $1, width: s, height: s)) }
            case .waves:
                for y in stride(from: -reach, to: reach, by: size) {
                    q.addPath(line(stride(from: -reach, through: reach, by: 5).map { ($0, y + sin($0 / size * 3.4) * size * 0.2) }))
                }
            case .scales:
                Self.grid(size, size * 0.5, shift: size * 0.5) { x, y in
                    q.go(x + size * 0.48, y)
                    q.addArc(center: at((x, y)), radius: size * 0.48, startAngle: .zero, endAngle: .radians(.pi), clockwise: false)
                }
            case .petals:
                let s = size * 1.35
                Self.grid(s, s, shift: s * 0.5) { x, y in
                    for k in 0 ..< 5 {
                        let turn = Double(k) / 5 * .pi * 2
                        q.addPath(circle(x + cos(turn) * s * 0.15, y + sin(turn) * s * 0.15, s * 0.11))
                    }
                }
            }
        }
    }

    func draw(_ g: GraphicsContext, _ path: Path, _ ink: Ink, _ size: Double) {
        switch self {
        case .waves: g.stroke(path, ink, size * 0.24)
        case .scales: g.stroke(path, ink, size * 0.1)
        default: g.fill(path, ink)
        }
    }
}
