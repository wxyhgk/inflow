import ActivityKit
import UIKit

/// 只负责开始、更新和结束 Live Activity。
/// 系统规则：只能在前台开始；App 自己在前台时岛不显示；退到后台后，靠一小段后台时间把灯点亮再结束。
@MainActor
final class IslandControl {
    private var activity: Activity<LampActivity>?
    private var ending: Task<Void, Never>?
    private var background = UIBackgroundTaskIdentifier.invalid

    init() {
        // 上次被中途关掉时留下的
        Task { for old in Activity<LampActivity>.activities { await old.end(nil, dismissalPolicy: .immediate) } }
    }

    /// 从开始长到收起，前后十几秒。说话和聊天时不占用岛。
    func grow(icon: String, seconds: Double, theme: String) {
        dismiss()
        let until = Date.now + max(seconds, 0.1)
        let state = LampActivity.ContentState(phase: .growing, icon: icon, from: .now, until: until)
        // 用户在系统设置里关掉了实时活动就没有岛，App 照常可用
        activity = try? Activity.request(attributes: LampActivity(theme: theme), content: .init(state: state, staleDate: until + 30))
        stayAwake()
    }

    /// 等画面里的灯打开，再点亮岛上的灯，留 4 秒，然后自己收掉。
    func light(after seconds: Double, icon: String) {
        guard let activity else { return }
        ending = Task {
            try? await Task.sleep(for: .seconds(seconds))
            if Task.isCancelled { return }
            let lit = LampActivity.ContentState(phase: .lit, icon: icon, from: .now, until: .now)
            await activity.update(.init(state: lit, staleDate: nil))
            try? await Task.sleep(for: .seconds(4))
            if Task.isCancelled { return }
            await activity.end(nil, dismissalPolicy: .immediate)
            if self.activity?.id == activity.id { self.activity = nil }
            rest()
        }
    }

    func dismiss() {
        ending?.cancel()
        guard let gone = activity else { return }
        activity = nil
        Task { await gone.end(nil, dismissalPolicy: .immediate) }
        rest()
    }

    private func stayAwake() {
        guard background == .invalid else { return }
        background = UIApplication.shared.beginBackgroundTask { [weak self] in self?.dismiss() }
    }

    private func rest() {
        guard background != .invalid else { return }
        UIApplication.shared.endBackgroundTask(background)
        background = .invalid
    }
}
