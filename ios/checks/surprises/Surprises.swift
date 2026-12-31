import SwiftUI

private struct Web: Decodable {
    struct Colors: Decodable { let hues: [String], ink: String, light: String, warm: String, green: String }

    let palette: Colors, me: Person, bond: Bond, all: [Surprise]
    let opening: Double, growth: [Double], words: [String], others: [[String]], can: [Bool], first: Int
}

private func hex(_ text: String) -> UInt32 { UInt32(text.dropFirst(), radix: 16)! }

/// 数字差一点点不算，其余要一模一样
private func same(_ a: Any?, _ b: Any?) -> Bool {
    switch (a, b) {
    case let (a as NSNumber, b as NSNumber): abs(a.doubleValue - b.doubleValue) < 1e-9
    case let (a as String, b as String): a == b
    case let (a as [Any], b as [Any]): a.count == b.count && zip(a, b).allSatisfy { same($0, $1) }
    case let (a as [String: Any], b as [String: Any]): a.allSatisfy { same($1, b[$0]) }
    default: false
    }
}

func run() throws {
    let data = FileHandle.standardInput.readDataToEndOfFile()
    let web = try JSONDecoder().decode(Web.self, from: data)
    let plans = (try JSONSerialization.jsonObject(with: data) as! [String: Any])["plans"] as! [[String: Any]]

    check("颜色就是网页默认主题的那一套", Palette.hues == web.palette.hues.map(hex) && [Palette.ink, Palette.light, Palette.warm, Palette.green] == [web.palette.ink, web.palette.light, web.palette.warm, web.palette.green].map { Ink(hex($0)) })
    check("服务会给的 8 种都会画，不认识的不画", Set(plans.map { $0["form"] as! String }) == Set(Toys.all.keys) && Toys.make("没有这种", 1) == nil)

    var wrong: [String] = []
    for one in plans {
        let form = one["form"] as! String, seed = one["seed"] as! Int, plan = one["plan"] as! [String: Any]
        let (look, toy) = Toys.make(form, seed)!
        let own = try JSONSerialization.jsonObject(with: JSONEncoder().encode(toy)) as! [String: Any]
        let colors = (plan["colors"] as! [String]).map(hex) == look.hues && plan["pattern"] as! String == look.pattern.rawValue
        let numbers = same([look.size, look.angle, look.tempo, look.phase], ["size", "angle", "tempo", "phase"].map { plan[$0]! })
        let bits = same(look.confetti.map { ["angle": $0.angle, "speed": $0.speed, "spin": $0.spin, "size": $0.size] }, plan["confetti"])
        if !(colors && numbers && bits && same(own, plan)) { wrong.append("\(form) \(seed)") }
    }
    check("同一个种子，颜色、纹样、形状和网页逐项相同（\(plans.count) 件）\(wrong.joined(separator: "，"))", wrong.isEmpty)
    check("拆开的节奏和网页一样", Wrapping.opening == web.opening && same([0.5, 0.7, 0.9, 1.1, 1.5, 2.1].map(Wrapping.growth), web.growth))

    let inside = Surprise.Inside(form: "kite", name: "", seed: 1, made_of: [])
    let act = ToyAct(), late = ToyAct(), calm = ToyAct()
    act.set(1, nil, playing: true)
    act.set(1, inside, playing: true)
    let first = act.since
    for i in 0 ... 60 { act.step(Date(timeIntervalSince1970: Double(i) * 0.04)) }
    let (popped, opened) = (act.popped, act.opened)
    act.set(1, inside, playing: false)
    check("拆开从盒子演起，演完停在小物上，只演一遍", first == 0 && popped && opened && act.since == nil)
    late.set(1, inside, playing: true)
    calm.set(1, nil, playing: false)
    calm.set(1, inside, playing: false)
    check("进来时就拆过的、减弱动态效果时，直接是小物", late.since == nil && calm.since == nil)

    let (all, bond, me) = (web.all, web.bond, web.me)
    check("用哪两件事做的，说法和网页一样", all.filter { $0.inside != nil }.map { $0.madeOf(me, in: bond) } == web.words)
    check("谁拆开过、能不能准备下一份，和网页一样", all.map { $0.openedBy(in: bond) } == web.others && [Surprise.canWrap([], in: bond), Surprise.canWrap(Array(all.prefix(2)), in: bond), Surprise.canWrap(all, in: bond)] == web.can)
    check("只提醒别人准备、我还没拆的", Surprise.fresh(all, me).map(\.id) == [web.first])
}
