import Foundation

func run() throws {
    let json = """
    {"id": 3, "title": "看日落", "note": "", "completed_on": "2026-08-03", "scene": {"icon": "sea", "time": "dusk"}, "多出来的字段": 1,
     "media": [{"id": 1, "kind": "video", "mime": "video/mp4", "url": "/api/media/1", "caption": "", "credit": "某摄影师", "source_url": "javascript:alert(1)"}]}
    """
    let item = try JSONDecoder().decode(Item.self, from: Data(json.utf8))
    check("读得懂清单里的一件事，多出的字段不妨碍", item.scene?.icon == "sea" && item.media?.count == 1)
    check("来源不是网页地址时不做成链接", item.media?[0].source == nil)
    let bare = try JSONDecoder().decode(Item.self, from: Data(#"{"id": 1, "title": "旧数据", "note": "", "completed_on": null}"#.utf8))
    check("没有 scene 和 media 也能读", bare.scene == nil && bare.media == nil)

    let api = API(base: URL(string: "http://127.0.0.1:8011")!)
    check("媒体地址接在服务地址后面", api.file(item.media![0])?.absoluteString == "http://127.0.0.1:8011/api/media/1")

    func quote(_ text: String) throws -> Quote? { try API.quote(in: Data(text.utf8)) }
    check("没有合适的诗句时就是没有", try quote(#"{"quote": null}"#) == nil)
    let hope = try quote(#"{"quote": {"id": "a", "text": "希望", "author": "狄金森", "era": "", "work": "希望", "origin": "Hope", "translation": "本项目自译", "source_url": "", "verified": true}}"#)
    check("诗句带作者、作品和原文", hope?.byline == "狄金森《希望》" && hope?.origin == "Hope")
    let rumor = try quote(#"{"quote": {"id": "b", "text": "今晚月色真美。", "author": "某名人", "work": "网络流传", "verified": false}}"#)
    check("查不到出处的只写网传", rumor?.byline == "网传")
    check("换一句带上看过的", Quote.address(7, skipping: ["a", "b"], at: api.base).absoluteString == "http://127.0.0.1:8011/api/items/7/quote?skip=a,b" && Quote.address(7, skipping: [], at: api.base).absoluteString == "http://127.0.0.1:8011/api/items/7/quote")

    func route(_ argument: String?, _ last: String?, _ local: String?) -> API.Route { API.Route(argument: argument, last: last, local: local) }
    func order(_ route: API.Route) -> [String] { route.stops.map(\.url.absoluteString) }
    let pinned = route("http://127.0.0.1:8012", "http://b:2", "http://127.0.0.1:8000")
    check("指定了测试地址就只连它：不试上次的、不试本机 8000、不去 Wi-Fi 里找", order(pinned) == ["http://127.0.0.1:8012"] && !pinned.wider)
    check("指定的地址写错了，也停在离线，不去找别的", ["随便写的", ""].allSatisfy { order(route($0, "http://b:2", "http://c:3")).isEmpty && !route($0, "http://b:2", "http://c:3").wider })
    let usual = route(nil, "http://b:2", "http://c:3")
    check("平时先试上次的，再试本机，最后去 Wi-Fi 里找", order(usual) == ["http://b:2", "http://c:3"] && usual.wider)
    check("重复和写错的地址跳过", order(route(nil, "http://c:3", "http://c:3")) == ["http://c:3"] && order(route(nil, "随便写的", nil)).isEmpty)
    func healthy(_ text: String, named: Bool) -> Bool { API.healthy(Data(text.utf8), named: named) != nil }
    let ours = #"{"status": "ok", "service": "lifelist", "id": "a1"}"#, old = #"{"status": "ok"}"#
    check("认得出我们的服务和它的 id", API.healthy(Data(ours.utf8), named: false)?.id == "a1")
    check("旧版服务只在自己指定地址时放行", healthy(old, named: true) && !healthy(old, named: false))
    check("别的服务不连", !healthy(#"{"status": "ok", "service": "别人家的", "id": "a1"}"#, named: true) && !healthy("<html>", named: true))
    check("上次找到的地址按自动发现核对", usual.stops.map(\.named) == [false, true])

    var passes = Passes()
    passes.keep("令牌甲", id: "甲")
    check("同一台 Mac 换了地址，令牌照用", passes.token(id: "甲", host: "10.0.0.9") == "令牌甲")
    check("同一个地址换了 Mac，令牌不给", passes.token(id: "乙", host: "10.0.0.9") == nil && passes.token(id: nil, host: "10.0.0.9") == nil)
    passes.adopt("旧令牌", host: "10.0.0.5")
    check("旧令牌第一次连上时搬到 id 下，只搬一次", passes.token(id: "丙", host: "10.0.0.5") == "旧令牌" && passes.token(id: "丁", host: "10.0.0.5") == nil && passes.token(id: "丙", host: "10.0.0.6") == "旧令牌")
    passes.keep(nil, id: "甲")
    check("离开后不再留着", passes.token(id: "甲", host: nil) == nil)
    check("只有一台时，等一会儿再直接连", Finder.decide(count: 1, waited: 0.2) == .wait && Finder.decide(count: 1, waited: 2) == .connect)
    check("有几台时让人选，一台没有时继续找", Finder.decide(count: 2, waited: 9) == .ask && Finder.decide(count: 0, waited: 9) == .wait)
    check("地址去掉网卡名", Finder.url(ip: "192.168.1.5%en0", port: 8000)?.absoluteString == "http://192.168.1.5:8000")

    func refusal(_ text: String) -> (String, Bool) {
        guard case let .refused(message, support) = API.refusal(Data(text.utf8)) else { return ("", false) }
        return (message, support)
    }
    check("认得出求助信息", refusal(#"{"detail": {"code": "support_notice", "message": "先照顾好自己"}}"#) == ("先照顾好自己", true))
    check("其它拒绝照原话显示", refusal(#"{"detail": {"code": "text_too_long", "message": "太长"}}"#) == ("太长", false))
    var first = false
    if case .joinFirst = API.refusal(Data(#"{"detail": {"code": "join_first", "message": "先告诉大家怎么称呼你。"}}"#.utf8)) { first = true }
    check("认得出要先报名字", first)
    check("看不懂的错误有一句通用的话", !refusal("<html>").0.isEmpty)
}
