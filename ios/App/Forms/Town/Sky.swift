import Foundation
import simd

/// 天色只看几点钟，不联网。和网页的 lib/sky.js 同一算法。
struct Sky: Equatable {
    var night: Double // 夜有多深
    var warm: Double // 朝霞晚霞有多浓
    var turn: Double // 太阳偏到哪边：-1 早上，1 傍晚

    static func at(_ hour: Double) -> Sky {
        let up = sin((hour - 6) / 12 * .pi)
        func step(_ a: Double, _ b: Double) -> Double { smooth((up - a) / (b - a)) }
        return Sky(night: 1 - step(-0.22, 0.12), warm: step(-0.2, 0.06) * (1 - step(0.12, 0.6)), turn: min(1, max(-1, (hour - 12) / 7)))
    }

    /// 演示用：启动参数 `-hour 21` 把时间定住
    static var hour: Double {
        if let fixed = UserDefaults.standard.string(forKey: "hour").flatMap(Double.init) { return fixed }
        let now = Calendar.current.dateComponents([.hour, .minute], from: .now)
        return Double(now.hour ?? 21) + Double(now.minute ?? 0) / 60
    }

    /// 早上在左，傍晚转到右边，越晚越低；夜里换成月亮
    var sun: SIMD3<Float> {
        let a = turn * 1.15 + 0.3
        let day = SIMD3(-0.62 * cos(a) + 0.28 * sin(a), -0.62 * sin(a) - 0.28 * cos(a), 0.73 * (1 - warm * 0.5))
        return SIMD3<Float>(simd_normalize(simd_mix(day, SIMD3(0.5, -0.42, 0.76), SIMD3(repeating: night))))
    }

    /// 慢慢变过去；返回还在不在变
    mutating func follow(_ goal: Sky, _ k: Double) -> Bool {
        func near(_ now: inout Double, _ to: Double) { now = abs(to - now) < 0.003 ? to : now + (to - now) * k }
        near(&night, goal.night)
        near(&warm, goal.warm)
        near(&turn, goal.turn)
        return self != goal
    }
}
