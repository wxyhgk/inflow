import SwiftUI

/// 一件事在屏幕上的位置和大小
struct Spot {
    var center: CGPoint
    var radius: Double
}

struct Bright: Equatable {
    var top = false
    var foot = false
}

/// 画面里能走进去的几片，和现在是不是走近了。没有分片的形式是空的
struct Walk: Equatable {
    struct Part: Equatable, Identifiable {
        let id: Int
        let name: String
        let count: Int
    }

    var parts: [Part] = []
    var near = false
    var whole = "" // 回到全景的按钮上写什么
}

/// 事情用什么样子长出来。小镇和小树各是一种；加新的，照着写一个，登记到 `Forms`。
/// 引擎、文字、光点和各幕动画只通过这里问位置，不知道画的是什么。
/// 已有的事不能因为多了一件而挪位置，这样新的一件才能接着长。
protocol Form: AnyObject {
    var id: String { get }
    var name: String { get }
    func tally(year: Int, done: Int, waiting: Int) -> String

    /// 写下时怎么选：做到了会怎样，还没做会怎样
    var choice: String { get }
    /// 刚记下一件没做的事时说的话
    var ready: String { get }

    /// 从全部的事里挑出放进画面的，排好顺序；`Picks` 里有两种
    func pick(_ items: [Item], year: Int) -> [Item]
    /// 清单变了，或者有一件要开始长
    func settle(_ stage: Stage)
    func step(_ stage: Stage, _ dt: Double)
    /// 还有东西在动，不能停下来不画
    func busy(_ stage: Stage) -> Bool

    /// 从后往前画的几层，在文字和光球之下
    var layers: [any Layer] { get }
    /// 自己画、自己接手势的画面，垫在最底下
    func scenery(_ stage: Stage, tapped: @escaping (CGPoint) -> Void) -> AnyView?
    /// 底色亮，直接写在上面的字要用深色。黄昏时上暗下亮，所以分开说
    var bright: Bright { get }
    /// 最后一幕：灯打开，或者楼长出来
    func ending() -> any Act

    func root(_ stage: Stage) -> CGPoint
    /// 光从起点走到正在长的那件事
    func route(_ stage: Stage) -> [CGPoint]
    func spot(_ index: Int, _ stage: Stage) -> Spot
    func hit(_ point: CGPoint, _ stage: Stage) -> Int?

    var walk: Walk { get }
    /// 点中的是一片，不是一件事：走进去，返回 true
    func enter(_ point: CGPoint, _ stage: Stage) -> Bool
    /// 走进一片；nil 是回到全景
    func visit(_ part: Int?, _ stage: Stage)
}

extension Form {
    func scenery(_ stage: Stage, tapped: @escaping (CGPoint) -> Void) -> AnyView? { nil }
    var bright: Bright { Bright() }
    var walk: Walk { Walk() }
    func enter(_ point: CGPoint, _ stage: Stage) -> Bool { false }
    func visit(_ part: Int?, _ stage: Stage) {}

    /// 离手指最近的那件
    func hit(_ point: CGPoint, _ stage: Stage) -> Int? {
        stage.lamps.indices
            .map { index -> (index: Int, far: Double, radius: Double) in
                let spot = spot(index, stage)
                return (index, hypot(spot.center.x - point.x, spot.center.y - point.y), spot.radius)
            }
            .filter { $0.far < max(24, $0.radius * 1.15) }
            .min { $0.far < $1.far }?.index
    }
}
