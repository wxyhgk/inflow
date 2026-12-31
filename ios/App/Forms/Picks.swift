import Foundation

/// 哪些事放进画面、按什么顺序。和网页的 `forms/items.js` 是同一套规则。
enum Picks {
    /// 所有年份的事，没做的也在，按记下的先后排：补记一件旧事，或者过了年，别的楼都不挪位置。
    /// 还没有编号的（刚说的、离线的）排在后面。
    static func everything(_ items: [Item]) -> [Item] {
        items.filter { $0.id > 0 }.sorted { $0.id < $1.id } + items.filter { $0.id <= 0 }
    }

    /// 今年做到的，按做到的先后
    static func doneThisYear(_ items: [Item], _ year: Int) -> [Item] {
        items.filter { $0.done && $0.completed_on?.hasPrefix("\(year)") == true }
            .sorted { ($0.completed_on!, abs($0.id)) < ($1.completed_on!, abs($1.id)) }
    }

    /// 种子只看是谁，不看哪一年：过了年还是同一座城
    static func seed(_ person: Int) -> Int { person }
}
