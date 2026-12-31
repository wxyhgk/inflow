import SwiftUI

struct Dusk: Theme {
    let id = "dusk"
    let name = "夜色"

    let sky: [Gradient.Stop] = [
        .init(color: Color(hex: 0x0A141C), location: 0),
        .init(color: Color(hex: 0x16242B), location: 0.32),
        .init(color: Color(hex: 0x4A3529), location: 0.6),
        .init(color: Color(hex: 0x8A5A38), location: 0.74),
    ]
    let sunlight = Color(hex: 0xFFB877)
    let sun = Color(hex: 0xFFF0CF)
    let ridges = [Color(hex: 0x2C1D16), Color(hex: 0x1D1512), Color(hex: 0x110F0F), Color(hex: 0x090B0D)]

    let ink = Color(hex: 0xF1F0EA)
    let quiet = Color(hex: 0xAAB6BA)
    let accent = Color(hex: 0xFFBF69)
    let card = Color(hex: 0x101920)

    let bark = Color(hex: 0x0A1219)
    let leaves = [Color(hex: 0x101D24), Color(hex: 0x26444A), Color(hex: 0xD9783F)]
    let glow = Color(hex: 0xFFC478)
    let sparks = [Color(hex: 0xFFD08A)]
    let orb = [Color(hex: 0xFFF6E4), Color(hex: 0xFFDFA9), Color(hex: 0xF3A65A)]
    let veil = Color(hex: 0x050A0F)
}
