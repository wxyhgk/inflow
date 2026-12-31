import SwiftUI

/// 安静地浮出一句。没有就什么也没有，不留空位。
struct QuoteView: View {
    let item: Int
    let api: API
    let ink: Color
    var grew: () -> Void = {} // 原文展开了，外面可能要滚一下
    @State private var quote: Quote?
    @State private var seen: [String] = []
    @State private var more = true // 还有没有可换的
    @State private var original = false
    @State private var asking = false
    @Environment(\.accessibilityReduceMotion) private var still

    var body: some View {
        VStack(spacing: 8) {
            if let quote {
                VStack(spacing: 8) {
                    Text(quote.text)
                        .font(.body)
                        .lineSpacing(5)
                        .accessibilityLabel("\(quote.text) \(quote.byline)")
                    if original, let origin = quote.origin {
                        Text(origin).italic().font(.footnote)
                    }
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 6) { byline(quote); buttons(quote) }
                        VStack(spacing: 0) { byline(quote); buttons(quote) }
                    }
                    .font(.footnote)
                    .padding(.vertical, -10) // 按钮要够得着，但不占那么高
                }
                .id(quote.id)
                .transition(.opacity)
            }
        }
        .foregroundStyle(ink)
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .task { await ask() }
    }

    private func byline(_ quote: Quote) -> some View {
        Text(quote.byline + (original ? quote.translation.map { "，\($0)" } ?? "" : ""))
            .opacity(0.8)
            .accessibilityHidden(true) // 已经和句子一起读了
    }

    private func buttons(_ quote: Quote) -> some View {
        HStack(spacing: 0) {
            if quote.origin != nil {
                Button(original ? "收起原文" : "原文") {
                    withAnimation(still ? nil : .easeOut(duration: 0.3)) {
                        original.toggle()
                    } completion: { if original { grew() } }
                }
            }
            if more { Button("换一句", action: another).disabled(asking) }
        }
        .buttonStyle(Faint())
        .opacity(0.65)
    }

    private func another() { Task { await ask() } }

    private func ask() async {
        guard !asking, quote == nil || more else { return }
        asking = true
        defer { asking = false }
        // 没读到就当没有，不打扰人
        guard let next = try? await api.quote(for: item, skipping: seen) else {
            if quote != nil { withAnimation(.easeOut(duration: 0.3)) { more = false } } // 换完了，留着眼前这句
            return
        }
        seen.append(next.id)
        withAnimation(.easeInOut(duration: still ? 0.2 : 0.9)) {
            original = false
            quote = next
        }
    }
}

/// 不显眼，但手指够得着
struct Faint: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .padding(.horizontal, 8)
            .frame(minWidth: 44, minHeight: 44)
            .contentShape(.rect)
            .opacity(configuration.isPressed ? 0.5 : 1)
    }
}
