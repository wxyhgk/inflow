import ActivityKit
import Foundation

/// 灵动岛和锁屏上能看到的全部内容。别人也看得见屏幕，所以这里没有这件事的原文。
struct LampActivity: ActivityAttributes {
    enum Phase: String, Codable { case growing, lit }

    struct ContentState: Codable, Hashable {
        var phase: Phase
        var icon: String
        /// 正在长的起止时间：进度由系统自己走，不需要 App 一直更新
        var from: Date
        var until: Date
    }

    var theme: String
}
