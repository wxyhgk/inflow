import SwiftUI

/// 一套长相。加新主题：照 Dusk.swift 写一个，登记到 `Themes.all`，再在 scripts/make-assets.mjs 里给图标配色。
protocol Theme: Sendable {
    var id: String { get }
    var name: String { get }

    var sky: [Gradient.Stop] { get }
    var sunlight: Color { get }
    var sun: Color { get }
    var ridges: [Color] { get }

    var ink: Color { get }
    var quiet: Color { get }
    var accent: Color { get }
    var card: Color { get }

    var bark: Color { get }
    /// 多数、少数、点缀
    var leaves: [Color] { get }
    var glow: Color { get }
    var sparks: [Color] { get }
    var orb: [Color] { get }
    var veil: Color { get }

    var press: Spring { get }
    var morph: Spring { get }
}

extension Theme {
    // 跟手的几乎不晃，变形的弹一下
    var press: Spring { Spring(mass: 1, stiffness: 632, damping: 26) }
    var morph: Spring { Spring(mass: 1, stiffness: 195, damping: 21) }

    func icon(_ key: String) -> String { "\(id)-\(key)" }
}

enum Themes {
    static let all: [any Theme] = [Dusk(), Dopamine()]
    static func find(_ id: String) -> any Theme { all.first { $0.id == id } ?? all[0] }
}

/// 紫色只用来标明「模拟」，不随主题变。
enum Simulated {
    static let ink = Color(hex: 0xE9D5FF)
    static let fill = Color(hex: 0x4A2A7A) // 实底，天亮天黑都看得清
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255)
    }
}
