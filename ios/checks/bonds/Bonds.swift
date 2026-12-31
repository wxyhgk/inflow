import Foundation

private struct Web: Decodable {
    let me: Person, bonds: [Bond], crowd: [Person], shared: String
    let names: [String], states: [String], inviters: [Int], shown: [[Int]], groups: [[[Int]]]
    let hues: [Int], couples: [Int], first: Int, second: Int
}

func run() throws {
    let web = try input(Web.self), (me, bonds) = (web.me, web.bonds)
    check("答应前的说明和网页一字不差", Bond.shared == web.shared)
    check("名字和进展的说法和网页一样", bonds.map(\.title) == web.names && bonds.map(\.status) == web.states)
    check("认得出是谁来邀请的", bonds.map { $0.inviter?.id ?? 0 } == web.inviters)
    check("藏起来的不进共同的画面", bonds.map { $0.shown.map(\.id) } == web.shown && !web.shown[2].contains(3))
    check("按人分组，自己在最前，藏起来的自己仍看得到", bonds.map { $0.byPerson(me).map { [$0.user.id] + $0.things.map(\.id) } } == web.groups)
    check("头像撞色时换的颜色和网页一样", Bond.recolour(web.crowd).map { $0.avatar_hue ?? -1 } == web.hues)
    check("同一个人只算一份「在一起」，回忆不算", [13, 14, 15, 99].map { Bond.couple(bonds, with: $0)?.id ?? 0 } == web.couples)

    let first = Bond.next(bonds, me, seen: [], server: "甲")
    check("有人邀请就提醒，先来的在前", first?.id == web.first)
    let seen = [first!.mark(me, server: "甲")]
    check("提醒过的不再弹，换一台服务重新算", Bond.next(bonds, me, seen: seen, server: "甲")?.id == web.second && Bond.next(bonds, me, seen: seen, server: "乙")?.id == web.first)

    let item = bonds[2].items[0].item
    check("放进画面的没有备注和遗憾程度", item.note.isEmpty && item.regret_level == nil)
}
