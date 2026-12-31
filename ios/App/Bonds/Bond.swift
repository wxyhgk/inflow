import Foundation

struct Person: Decodable, Identifiable, Hashable {
    var id: Int
    var display_name: String
    var avatar_hue: Int?
}

/// 两个人在一起、一家人，或者几个朋友。规则和说法与网页的 `bonds/bonds.js` 相同。
struct Bond: Decodable, Identifiable, Equatable {
    enum Kind: String, Decodable {
        case couple, family, friends
        /// 没起名字时怎么叫
        var word: String { self == .friends ? "朋友" : self == .family ? "一家人" : "两个人" }
    }
    /// 对我来说：等我答应、等对方、在一起、已是回忆
    enum State: String, Decodable { case invited, waiting, together, memory }

    struct Member: Decodable, Equatable {
        var user: Person
        var state: String
    }

    struct Thing: Decodable, Identifiable, Equatable {
        var id: Int
        var title: String
        var status: String
        var completed_on: String?
        var by: Int
        var hidden: Bool
        var scene: Item.Scene?

        var done: Bool { status == "done" }
        var item: Item { Item(id: id, title: title, note: "", status: status, completed_on: completed_on, scene: scene) }
    }

    var id: Int
    var kind: Kind
    var name: String
    var state: State
    var put_away: Bool
    var people: [Member]
    var items: [Thing]

    /// 答应之前要写清楚的事。邀请的人和收到的人看到的是同一句。
    static let shared = "你们默认能看到彼此清单里每件事的标题、进度和画面，看不到备注。不想给看的，随时可以逐件藏起来。"

    var here: [Person] { people.filter { $0.state == "together" }.map(\.user) }
    var asked: [Person] { people.filter { $0.state == "invited" }.map(\.user) }
    /// 谁来邀请的：已经在里面、最早的那一位
    var inviter: Person? { here.first }
    /// 放进共同画面的事。藏起来的只有自己知道，不画
    var shown: [Thing] { items.filter { !$0.hidden } }

    var title: String {
        if kind != .couple { return name.isEmpty ? kind.word : name }
        return people.isEmpty ? "两个人" : "我和 \(Self.names(people.map(\.user)))"
    }

    var status: String {
        switch state {
        case .invited: "等你回答"
        case .waiting: "等 \(Self.names(asked)) 回答"
        case .memory: "回忆"
        case .together: kind == .couple ? "在一起" : "\(here.count + 1) 个人"
        }
    }

    static func names(_ people: [Person]) -> String { people.map(\.display_name).joined(separator: "、") }

    /// 自己在最前，撞了颜色的换开
    func everyone(_ me: Person) -> [Person] { Self.recolour([me] + people.map(\.user)) }

    /// 每个人一组，自己在最前
    func byPerson(_ me: Person) -> [(user: Person, things: [Thing])] {
        everyone(me).map { user in (user, items.filter { $0.by == user.id }) }.filter { !$0.things.isEmpty }
    }

    // MARK: 提醒

    /// 提醒过的邀请记在这台手机上，换了人或换了服务各记各的
    func mark(_ me: Person, server: String?) -> String { "\(server ?? "")/\(me.id)/\(id)" }

    static func next(_ bonds: [Bond], _ me: Person, seen: [String], server: String?) -> Bond? {
        bonds.first { $0.state == .invited && $0.inviter != nil && !seen.contains($0.mark(me, server: server)) }
    }

    /// 和这个人现在的「在一起」，不算回忆
    static func couple(_ bonds: [Bond], with person: Int) -> Bond? {
        bonds.first { $0.kind == .couple && $0.state != .memory && $0.people.contains { $0.user.id == person } }
    }

    // MARK: 头像的颜色

    private static let hues = [20, 200, 140, 50, 340, 170, 230, 90, 0, 115, 70, 215]
    private static func gap(_ a: Int, _ b: Int) -> Int { min(abs(a - b), 360 - abs(a - b)) }
    /// 避开留给「模拟」的紫色
    static func tone(_ hue: Int) -> Int { hue >= 240 && hue < 330 ? hue - 220 : hue }

    /// 颜色是随机来的，放在一起可能很像：撞上的那位换一个
    static func recolour(_ users: [Person]) -> [Person] {
        var taken: [Int] = []
        return users.map { user in
            func far(_ hue: Int) -> Int { taken.map { gap(tone(hue), $0) }.min() ?? 360 }
            let own = user.avatar_hue ?? 0
            let hue = far(own) >= 45 ? own : hues.reduce(own) { far($1) > far($0) ? $1 : $0 }
            taken.append(tone(hue))
            var user = user
            user.avatar_hue = hue
            return user
        }
    }
}

/// 同在现场的人
struct Neighbour: Decodable, Identifiable, Equatable {
    struct Link: Decodable, Equatable { var id: Int, status: String }

    var user: Person
    var lamps: Int
    var connection: Link?
    var id: Int { user.id }
}

/// 别人向我打的招呼
struct Hello: Decodable, Identifiable, Equatable {
    var id: Int
    var other: Person
    var incoming: Bool
    var status: String
    var real: Bool
}
