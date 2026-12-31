import ActivityKit
import SwiftUI
import WidgetKit

@main
struct IslandBundle: WidgetBundle {
    var body: some Widget { IslandWidget() }
}

struct IslandWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: LampActivity.self) { context in
            LockScreen(state: context.state, theme: Themes.find(context.attributes.theme))
        } dynamicIsland: { context in
            let theme = Themes.find(context.attributes.theme)
            let state = context.state
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    LampFace(state: state, theme: theme, size: 52).padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Trailing(state: state, theme: theme, size: 34).frame(width: 52, height: 52)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(state.words).font(.headline).foregroundStyle(theme.ink).contentTransition(.opacity)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Growth(state: state, theme: theme).padding(.horizontal, 10).padding(.vertical, 6)
                }
            } compactLeading: {
                LampFace(state: state, theme: theme, size: 24)
            } compactTrailing: {
                Trailing(state: state, theme: theme, size: 20)
            } minimal: {
                LampFace(state: state, theme: theme, size: 22)
            }
            .keylineTint(theme.accent)
        }
    }
}

extension LampActivity.ContentState {
    var words: String {
        switch phase {
        case .growing: "正在长"
        case .lit: "一盏灯亮了"
        }
    }
}

private struct LampFace: View {
    let state: LampActivity.ContentState
    let theme: any Theme
    let size: Double

    var body: some View {
        Image(theme.icon(state.icon))
            .resizable()
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

private struct Trailing: View {
    let state: LampActivity.ContentState
    let theme: any Theme
    let size: Double

    var body: some View {
        switch state.phase {
        case .growing:
            // 由系统按时间自己走，App 停住也会继续
            ProgressView(timerInterval: state.from ... state.until, countsDown: false, label: { EmptyView() }, currentValueLabel: { EmptyView() })
                .progressViewStyle(.circular)
                .tint(theme.accent)
                .frame(width: size, height: size)
                .accessibilityLabel(state.words)
        case .lit:
            Image(systemName: "sparkles").font(.system(size: size * 0.8)).foregroundStyle(theme.accent)
                .transition(.scale.combined(with: .opacity))
                .accessibilityLabel(state.words)
        }
    }
}

/// 一根枝：长的时候由系统推着走，亮了以后填满
private struct Growth: View {
    let state: LampActivity.ContentState
    let theme: any Theme

    var body: some View {
        Group {
            if state.phase == .growing {
                ProgressView(timerInterval: state.from ... state.until, countsDown: false, label: { EmptyView() }, currentValueLabel: { EmptyView() })
            } else {
                ProgressView(value: 1)
            }
        }
        .progressViewStyle(.linear)
        .tint(theme.accent)
        .accessibilityHidden(true)
    }
}

private struct LockScreen: View {
    let state: LampActivity.ContentState
    let theme: any Theme

    var body: some View {
        HStack(spacing: 16) {
            LampFace(state: state, theme: theme, size: 52)
            VStack(alignment: .leading, spacing: 10) {
                Text(state.words).font(.headline).foregroundStyle(theme.ink)
                Growth(state: state, theme: theme)
            }
        }
        .padding(18)
        .activityBackgroundTint(theme.card.opacity(0.9))
        .activitySystemActionForegroundColor(theme.accent)
    }
}
