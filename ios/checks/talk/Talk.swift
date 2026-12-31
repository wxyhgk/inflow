import Foundation

func run() throws {
    let heard = try JSONDecoder().decode(Heard.self, from: Data(#"{"text": "学会了游泳", "tone": {"energy": 0.2, "pitch": null, "pace": 0.1, "pauses": 0.7, "arousal": null}, "seconds": 3.1}"#.utf8))
    check("读得懂听到的话", heard.text == "学会了游泳")
    check("语气只说快慢轻重", heard.tone?.words == "说得慢，声音轻，停顿比较多")
    check("算不准的语气就不说", Heard.Tone(energy: nil, pace: nil, pauses: nil).words == nil && Heard.Tone(energy: 0.5, pace: 0.5, pauses: 0.1).words == nil)

    var reader = TalkReader()
    let lines = [#"data: {"text": "拖了三年"}"#, "", #"data: {"text": "，还是看完了。"}"#, "event: done", #"data: {"simulated": true, "support": false, "label": "本机 AI"}"#]
    check("一段一段读对话，最后收到结束", lines.compactMap { reader.read($0) } == [.text("拖了三年"), .text("，还是看完了。"), .done(support: false)])
    check("中途出错读得出原因", ["event: error", #"data: {"code": "talk_timeout", "message": "请再说一遍"}"#].compactMap { reader.read($0) } == [.failed("请再说一遍")])
    check("出错之后还能接着读", reader.read(#"data: {"text": "好"}"#) == .text("好"))

    let sent = try JSONSerialization.jsonObject(with: JSONEncoder().encode(Talk.Turn(role: "user", content: "你好"))) as? [String: String]
    check("发出去的历史只有角色和内容", sent == ["role": "user", "content": "你好"])

    if case let .refused(message, support) = API.refusal(Data(#"{"detail": {"code": "no_transcriber", "message": "Ollama 没有在运行"}}"#.utf8), status: 501) {
        check("没装模型时，说能怎么办，不说技术原因", message.contains("自己写") && !message.contains("Ollama") && !support)
    } else { check("没装模型时，说能怎么办，不说技术原因", false) }

    func item(_ id: Int, _ day: String) -> Item { Item(id: id, title: "事\(id)", note: "", created_at: "\(day)T09:00:00") }
    let open = [item(3, "2026-12-31"), item(2, "2026-05-01"), item(1, "2026-03-01")]
    check("一天只问一次", !Later.due(last: "2026-12-31", today: "2026-12-31") && Later.due(last: "2026-12-30", today: "2026-12-31") && Later.due(last: nil, today: "2026-12-31"))
    check("今天刚写的不问，其余轮着来", Set((0 ..< 6).compactMap { Later.pick(open, today: "2026-12-31", day: $0)?.id }) == [1, 2])
    let zone = TimeZone.current
    NSTimeZone.default = TimeZone(identifier: "Asia/Shanghai")!
    check("过了零点就是新的一天，不等 UTC", Later.day("2026-12-30T17:00:00.000+00:00") == "2026-12-31" && Later.day("2026-12-30T15:59:00+00:00") == "2026-12-30")
    NSTimeZone.default = zone
    check("没有可问的就不问", Later.pick([open[0]], today: "2026-12-31", day: 4) == nil)
}
