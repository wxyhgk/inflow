import SwiftUI

/// 同一个种子，每次出来的一串数都一样；和网页的 `lib/random.js` 同一串
struct Dice {
    private var a: UInt32

    init(_ seed: Int) { a = UInt32(truncatingIfNeeded: seed) }

    mutating func roll() -> Double {
        a &+= 0x6D2B_79F5
        var t = (a ^ a >> 15) &* (1 | a)
        t = (t &+ (t ^ t >> 7) &* (61 | t)) ^ t
        return Double(t ^ t >> 14) / 4_294_967_296
    }

    mutating func between(_ a: Double, _ b: Double) -> Double { a + roll() * (b - a) }
    mutating func pick<T>(_ list: [T]) -> T { list[Int(roll() * Double(list.count))] }
    mutating func some<T>(_ count: Int, _ make: (inout Dice) -> T) -> [T] { (0 ..< count).map { _ in make(&self) } }

    mutating func shuffle<T>(_ list: [T]) -> [T] {
        var all = list
        for i in stride(from: all.count - 1, to: 0, by: -1) { all.swapAt(i, Int(roll() * Double(i + 1))) }
        return all
    }
}

struct Ink: Equatable {
    var r, g, b: Double

    init(_ hex: UInt32) { (r, g, b) = (Double(hex >> 16 & 255) / 255, Double(hex >> 8 & 255) / 255, Double(hex & 255) / 255) }

    /// 两种颜色混在一起，t 是第二种占多少
    func blend(_ other: Ink, _ t: Double) -> Ink {
        var next = self
        (next.r, next.g, next.b) = (r + (other.r - r) * t, g + (other.g - g) * t, b + (other.b - b) * t)
        return next
    }

    func color(_ alpha: Double = 1) -> Color { Color(red: r, green: g, blue: b, opacity: alpha) }
}

/// 小物的颜色固定用网页默认主题的那一套，不随 App 的配色变：同一份惊喜在哪里看都是同一件。
enum Palette {
    static let hues: [UInt32] = [0x4BB4FF, 0xFFC928, 0xFF7FA0, 0x3CCB7F, 0xFF8A3D]
    static let ink = Ink(0x0F1226), light = Ink(0xFFFFFF), warm = Ink(0xFFC928), green = Ink(0x3CCB7F)
}

/// 一件小物的颜色、纹样和快慢，按种子定好；掷骰子的顺序和网页的 `planOf` 一致，不能改。
struct Look {
    struct Bit { var angle, speed, spin, size: Double }

    let hues: [UInt32] // 前三种
    let pattern: Pattern
    let size, angle, tempo: Double
    let confetti: [Bit]
    let phase: Double
    let marks: Path // 铺好的纹样，每帧都要用

    var a: Ink { Ink(hues[0]) }
    var b: Ink { Ink(hues[1]) }
    var c: Ink { Ink(hues[2]) }

    init(_ dice: inout Dice) {
        hues = Array(dice.shuffle(Palette.hues).prefix(3))
        pattern = dice.pick(Pattern.allCases)
        size = dice.between(13, 24)
        angle = dice.between(-0.8, 0.8)
        tempo = dice.between(0.75, 1.3)
        confetti = dice.some(34) { d in
            Bit(angle: d.between(-.pi, 0) + d.between(-0.3, 0.3), speed: d.between(50, 125), spin: d.between(-2, 2), size: d.between(3, 6))
        }
        phase = dice.between(0, .pi * 2)
        marks = pattern.path(size)
    }
}

/// 一种小物。加新的：在 Toys/ 写一个，登记到 `Toys.all`；名字是服务给的 form。
protocol Toy: Encodable {
    init(_ dice: inout Dice)
    func draw(_ g: GraphicsContext, _ p: Look, _ t: Double, _ one: Image?, _ two: Image?)
}

enum Toys {
    static let all: [String: any Toy.Type] = [
        "lantern": Lantern.self, "music_box": MusicBox.self, "snow_globe": SnowGlobe.self, "paper_boat": PaperBoat.self,
        "tiny_house": TinyHouse.self, "kite": Kite.self, "star": Star.self, "clock": Clock.self,
    ]

    static func make(_ form: String, _ seed: Int) -> (look: Look, toy: any Toy)? {
        var dice = Dice(seed)
        let look = Look(&dice)
        return all[form].map { (look, $0.init(&dice)) }
    }
}
