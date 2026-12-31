import SwiftUI
import UIKit

/// 字碎成光点，盘旋着拼成那幅画。
final class Shatter: Act {
    let seconds = 2.35

    private struct Bit {
        var x: Double, y: Double, vx: Double, vy: Double
        var late: Double
        var tx: Double, ty: Double
        var color: Int
        var size: Double
    }

    private var bits: [Bit] = []
    private var palette: [Color] = []

    func start(_ stage: Stage, _ show: Show) {
        let lit = Self.sample(show.words, length: stage.length, in: stage.size)
        let icon = Pixels(UIImage(named: stage.theme.icon(show.lamp.icon)))
        var known: [Int: Int] = [:]
        bits = (0 ..< 1500).map { i in
            let at = lit.randomElement() ?? stage.orb
            let spin = Double.random(in: 0 ..< .pi * 2), push = Double.random(in: 40 ... 300)
            let angle = Double.random(in: 0 ..< .pi * 2), reach = Double.random(in: 0 ... 1).squareRoot() * 0.455
            let u = 0.5 + cos(angle) * reach, v = 0.5 + sin(angle) * reach
            let rgb = icon.color(u, v)
            let slot = known[rgb] ?? {
                palette.append(Color(red: lift(rgb >> 8), green: lift(rgb >> 4), blue: lift(rgb)))
                known[rgb] = palette.count - 1
                return palette.count - 1
            }()
            return Bit(x: at.x, y: at.y, vx: cos(spin) * push, vy: sin(spin) * push - 90, late: .random(in: 0 ... 0.45),
                       tx: stage.focus.x + (u - 0.5) * stage.picture, ty: stage.focus.y + (v - 0.5) * stage.picture,
                       color: slot, size: i % 9 == 0 ? 2.8 : 1.6)
        }
    }

    // 深色剪影在夜空里看不见，提亮一点
    private func lift(_ level: Int) -> Double { mix(Double(level & 15) / 15, 1, 0.12) }

    func draw(_ g: GraphicsContext, _ stage: Stage, _ show: Show, _ p: Double, _ dt: Double) {
        let t = p * seconds, time = stage.time, focus = stage.focus
        show.veil = smooth(t / 0.5)
        var plain = Path()
        var colored: [Int: Path] = [:]
        for i in bits.indices {
            var bit = bits[i]
            let pull = smooth(part(t, 0.45 + bit.late, 1.75 + bit.late * 0.4))
            let flow = (1 - pull) * 620
            bit.vx += (sin(bit.y * 0.011 + time * 2.1) + cos(bit.x * 0.007 - time)) * flow * dt
            bit.vy += (cos(bit.x * 0.01 - time * 1.7) + sin(bit.y * 0.008 + time)) * flow * dt
            let ox = focus.x - bit.x, oy = focus.y - bit.y
            bit.vx += (ox * 2.2 - oy * 4.2) * (1 - pull) * dt
            bit.vy += (oy * 2.2 + ox * 4.2) * (1 - pull) * dt
            let drag = exp(-dt * mix(1.6, 7, pull)), snap = 1 - exp(-dt * pull * pull * 11)
            bit.vx *= drag
            bit.vy *= drag
            bit.x += bit.vx * dt
            bit.y += bit.vy * dt
            bit.x += (bit.tx - bit.x) * snap
            bit.y += (bit.ty - bit.y) * snap
            bits[i] = bit
            let size = bit.size * mix(1, 1.7, pull)
            let rect = CGRect(x: bit.x - size / 2, y: bit.y - size / 2, width: size, height: size)
            if pull > 0.55 { colored[bit.color, default: Path()].addRect(rect) } else { plain.addRect(rect) }
        }
        var g = g
        g.opacity = 1 - part(t, 2.0, 2.35)
        g.fill(plain, with: .color(stage.theme.accent))
        for (color, path) in colored { g.fill(path, with: .color(palette[color])) }
    }

    /// 字的笔画上有哪些点
    private static func sample(_ words: [Stage.Word], length: Int, in size: CGSize) -> [CGPoint] {
        guard !words.isEmpty else { return [] }
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let image = UIGraphicsImageRenderer(size: size, format: format).image { _ in
            for place in WordsLayer.places(words, length: length, in: size) {
                let text = NSAttributedString(string: place.word.char, attributes: [.font: UIFont.systemFont(ofSize: place.font), .foregroundColor: UIColor.white])
                let box = text.size()
                text.draw(at: CGPoint(x: place.at.x - box.width / 2, y: place.at.y - box.height / 2))
            }
        }
        let pixels = Pixels(image, width: Int(size.width), height: Int(size.height))
        return pixels.lit()
    }
}

/// 读图片的像素
private struct Pixels {
    private let width: Int, height: Int
    private var data: [UInt8]

    init(_ image: UIImage?, width: Int = 96, height: Int = 96) {
        (self.width, self.height) = (width, height)
        data = [UInt8](repeating: 0, count: width * height * 4)
        guard let cg = image?.cgImage else { return }
        data.withUnsafeMutableBytes { bytes in
            let context = CGContext(data: bytes.baseAddress, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4,
                                    space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
            context?.draw(cg, in: CGRect(x: 0, y: 0, width: width, height: height))
        }
    }

    /// 每个通道取 16 级，同色的光点才能一起画
    func color(_ u: Double, _ v: Double) -> Int {
        let i = (Int(v * Double(height)) * width + Int(u * Double(width))) * 4
        return Int(data[i] >> 4) << 8 | Int(data[i + 1] >> 4) << 4 | Int(data[i + 2] >> 4)
    }

    func lit() -> [CGPoint] {
        stride(from: 0, to: data.count, by: 4).filter { data[$0 + 3] > 120 }.map { CGPoint(x: $0 / 4 % width, y: $0 / 4 / width) }
    }
}
