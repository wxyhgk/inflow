import SwiftUI

/// 打开时最多问一件，一天最多一次。三个回答一样好。
struct LaterCard: View {
    let life: Life
    let item: Item
    let theme: any Theme
    @State private var sure = false

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 4) {
                Text(item.title).font(.headline)
                Text("后来去做了吗？").foregroundStyle(theme.quiet)
            }
            HStack(spacing: 10) {
                Button("做了") { life.did(item) }
                Button("还没") { life.notYet() }
                Button("放下它") { sure = true }
            }
            .buttonStyle(Pill(theme: theme, main: false))
        }
        .alert("放下「\(item.title)」？", isPresented: $sure) {
            Button("放下它", role: .destructive) { life.letGo(item) }
            Button("先留着", role: .cancel) {}
        } message: {
            Text("它会从清单里删掉，不能恢复。")
        }
    }
}
