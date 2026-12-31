import SwiftUI

struct Dopamine: Theme {
    let id = "dopamine"
    let name = "多巴胺"

    let sky: [Gradient.Stop] = [
        .init(color: Color(hex: 0x14152E), location: 0),
        .init(color: Color(hex: 0x2A2358), location: 0.34),
        .init(color: Color(hex: 0x8C3B6E), location: 0.6),
        .init(color: Color(hex: 0xFF7A5C), location: 0.76),
    ]
    let sunlight = Color(hex: 0xFFC928)
    let sun = Color(hex: 0xFFE07A)
    let ridges = [Color(hex: 0x5A2656), Color(hex: 0x3A1D4A), Color(hex: 0x24173A), Color(hex: 0x16122B)]

    let ink = Color(hex: 0xFFFDF8)
    let quiet = Color(hex: 0xD5CDE6)
    let accent = Color(hex: 0xFFC928)
    let card = Color(hex: 0x231C42)

    let bark = Color(hex: 0x1A1433)
    let leaves = [Color(hex: 0x3CCB7F), Color(hex: 0x4BB4FF), Color(hex: 0xFF7FA0)]
    let glow = Color(hex: 0xFFB03D)
    let sparks = [Color(hex: 0xFF8A3D), Color(hex: 0xFFC928), Color(hex: 0x3CCB7F), Color(hex: 0x4BB4FF), Color(hex: 0xFF7FA0)]
    let orb = [Color(hex: 0xFFE9DA), Color(hex: 0xFFC928), Color(hex: 0xFF7FA0)]
    let veil = Color(hex: 0x0E0B22)

    // 更 Q 弹
    let morph = Spring(mass: 1, stiffness: 195, damping: 15)
}
