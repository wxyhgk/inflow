import SwiftUI

/// 松手之后的一幕。各幕互不引用，只读写 Stage 和 Show 的公共字段，所以可以单独换掉、调换或抽走。
protocol Act: AnyObject {
    var seconds: Double { get }
    /// 比上一幕结束早多少秒开始
    var overlap: Double { get }
    /// 开始时调用一次
    func start(_ stage: Stage, _ show: Show)
    /// p 是这一幕自己的 0…1
    func draw(_ g: GraphicsContext, _ stage: Stage, _ show: Show, _ p: Double, _ dt: Double)
}

extension Act {
    var overlap: Double { 0 }
    func start(_ stage: Stage, _ show: Show) {}
}

/// 换动画，改这两行。最后一幕由形式给：树是亮灯，小镇是起楼。
enum Timeline {
    /// 自己刚说的
    static func spoken(_ form: any Form) -> [any Act] { [Shatter(), Picture(), Seed(), Climb(), form.ending()] }
    /// 从别处记下的（例如另一个程序），没有文字可碎
    static func arrived(_ form: any Form) -> [any Act] { [Seed(), Climb(), form.ending()] }
}
