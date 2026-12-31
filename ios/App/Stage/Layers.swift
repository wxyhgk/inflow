import SwiftUI

/// 一直在画面里的东西，按数组顺序从后往前画。
protocol Layer {
    func draw(_ g: GraphicsContext, _ stage: Stage, _ dt: Double)
}

enum Layers {
    static let standard: [any Layer] = [Veil(), WordsLayer(), OrbHalo()] // 形式自己的几层在它们下面
}

/// 说话和显影时，后面的一切暗下去
struct Veil: Layer {
    func draw(_ g: GraphicsContext, _ stage: Stage, _ dt: Double) {
        let dark = max((stage.show?.veil ?? 0) * 0.66, stage.gather * 0.6)
        guard dark > 0.01 else { return }
        g.fill(Path(CGRect(origin: .zero, size: stage.size)), with: .color(stage.theme.veil.opacity(dark)))
    }
}

struct WordsLayer: Layer {
    func draw(_ g: GraphicsContext, _ stage: Stage, _ dt: Double) {
        for place in Self.places(stage.words, length: stage.length, in: stage.size) {
            let p = smooth((stage.time - place.word.born) / 0.55)
            let at = CGPoint(x: place.at.x, y: place.at.y + (1 - p) * 26)
            stage.glow(g, at, place.font, (1 - p) * 0.9)
            var g = g
            g.opacity = p
            g.draw(Text(place.word.char).font(.system(size: place.font)).foregroundStyle(stage.theme.ink), at: at)
        }
    }

    /// 每个字站在哪里。碎成光点的一幕用同一份位置取样。
    static func places(_ words: [Stage.Word], length: Int, in size: CGSize) -> [(word: Stage.Word, at: CGPoint, font: Double)] {
        guard !words.isEmpty else { return [] }
        let font = min(34, size.width * 0.86 / 9)
        let most = max(6, Int(size.width * 0.86 / (font * 1.06)))
        let rows = (length + most - 1) / most
        let per = max(1, (max(length, words.count) + rows - 1) / rows)
        let lines = stride(from: 0, to: words.count, by: per).map { Array(words[$0 ..< min($0 + per, words.count)]) }
        let top = size.height * 0.4 - Double(lines.count) * font * 0.75
        return lines.enumerated().flatMap { row, line in
            line.enumerated().map { col, word in
                let x = size.width / 2 + (Double(col) - Double(line.count - 1) / 2) * font * 1.06
                return (word, CGPoint(x: x, y: top + (Double(row) + 0.5) * font * 1.5), font)
            }
        }
    }
}

/// 光球外圈会随声音起伏的轮廓；球本身是按钮，在 PressOrb 里
struct OrbHalo: Layer {
    func draw(_ g: GraphicsContext, _ stage: Stage, _ dt: Double) {
        guard stage.awake > 0.01 else { return }
        var g = g
        g.opacity = stage.awake
        let (gather, level, time) = (stage.gather, stage.level, stage.air)
        let r = 34 + gather * 14 + level * 9
        stage.glow(g, stage.orb, r * (3 + gather * 3 + level * 0.8), 0.5 + gather * 0.4)
        g.blendMode = .plusLighter
        for k in 0 ..< 3 {
            let depth = Double(k)
            let swell = (2 + gather * 7 + level * 13) * (1 - depth * 0.22)
            var line = Path()
            for i in 0 ... 72 {
                let angle = Double(i) / 72 * .pi * 2
                let wave = sin(angle * 3 + time * (1.7 + depth * 0.5) + depth * 2) * 0.5
                    + sin(angle * 5 - time * (2.4 + depth * 0.3)) * 0.32
                    + sin(angle * 2 + time * 1.1 + depth) * 0.4
                let reach = r + 5 + depth * 7 * (0.35 + gather) + (stage.still ? 0 : wave * swell)
                let point = CGPoint(x: stage.orb.x + cos(angle) * reach, y: stage.orb.y + sin(angle) * reach)
                if i == 0 { line.move(to: point) } else { line.addLine(to: point) }
            }
            line.closeSubpath()
            let color = stage.theme.sparks[k % stage.theme.sparks.count]
            g.stroke(line, with: .color(color.opacity(0.75 - depth * 0.2)), lineWidth: 1.6)
        }
    }
}
