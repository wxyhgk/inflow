import SwiftUI

/// 附加功能。主线不知道它们是谁：删掉一个，就删它的目录和这里的一行。
@MainActor
enum Addons {
    static let all: [any Addon] = [
        BondsAddon(),
        SurprisesAddon(), // 放在「在一起」里，拿掉「在一起」时要一起拿掉
    ]
}

/// 盖在首页上的一层，放什么、放在哪由它自己定。只在连着服务时出现。
@MainActor
protocol Addon {
    var id: String { get }
    func layer(_ place: Place) -> AnyView
}

extension Addon {
    func layer(_ place: Place) -> AnyView { AnyView(EmptyView()) }
}

/// 附加功能能从主线拿到的东西
struct Place {
    let api: API
    let news: Int // 服务里每有变化就加一
    let scenes: Scenes
    let form: String
    let theme: any Theme
}
