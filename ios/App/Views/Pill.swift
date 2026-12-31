import SwiftUI

/// 整行的圆角按钮：主要的那个用强调色，其余的安静一些
struct Pill: ButtonStyle {
    let theme: any Theme
    var main = true
    @Environment(\.isEnabled) private var enabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .frame(maxWidth: .infinity, minHeight: 50)
            .foregroundStyle(main ? theme.bark : theme.ink)
            .background(main ? AnyShapeStyle(theme.accent) : AnyShapeStyle(.white.opacity(0.1)), in: .capsule)
            .opacity(enabled ? (configuration.isPressed ? 0.7 : 1) : 0.4)
    }
}
