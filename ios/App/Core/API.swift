import Foundation

struct API: Sendable {
    enum Failure: Error {
        case unreachable
        /// 服务端明确拒绝；support 表示返回的是求助信息
        case refused(message: String, support: Bool)
        /// 现场模式：要先报上名字
        case joinFirst
    }

    let base: URL
    var id: String? // 同一台 Mac 的同一个库固定不变

    /// 去哪里找服务。平时：先试上次连上的，模拟器里再试本机，都不通就在 Wi-Fi 里找。
    /// 启动参数 `-server http://…` 指定了地址时只认这一个，不通就停在离线：检查和截图不会误连别的库。
    struct Route: Equatable {
        struct Stop: Equatable {
            let url: URL
            let named: Bool // 人自己指定的，不是在 Wi-Fi 里找到后记下的
        }

        let stops: [Stop]
        let wider: Bool // 都不通时，可不可以去 Wi-Fi 里找

        init(argument: String?, last: String?, local: String?) {
            func stop(_ text: String?, _ named: Bool) -> Stop? {
                guard let url = text.flatMap(URL.init(string:)), url.host() != nil else { return nil }
                return Stop(url: url, named: named)
            }
            wider = argument == nil
            guard wider else {
                stops = [stop(argument, true)].compactMap(\.self)
                return
            }
            let mac = stop(local, true)
            let before = stop(last, mac?.url.absoluteString == last)
            stops = [before, mac?.url == before?.url ? nil : mac].compactMap(\.self)
        }

        static var now: Route {
            var local: String?
            #if targetEnvironment(simulator)
            local = Bundle.main.object(forInfoDictionaryKey: "LifeTreeServer") as? String
            #endif
            let saved = UserDefaults.standard
            return Route(argument: saved.string(forKey: "server"), last: saved.string(forKey: "lastServer"), local: local)
        }
    }

    static func remember(_ base: URL?) { UserDefaults.standard.set(base?.absoluteString, forKey: "lastServer") }

    /// 先确认对面真是我们的服务、是哪一台，再把话和令牌发过去。这一问不带令牌。
    /// 自己指定的地址可以是还没有 service 字段的旧版服务；自动找到的必须有。
    static func check(_ base: URL, named: Bool) async -> API? {
        var request = URLRequest(url: URL(string: "/api/health", relativeTo: base)!)
        request.timeoutInterval = 2
        request.httpShouldHandleCookies = false
        guard let data = try? await API(base: base).send(request), let health = healthy(data, named: named) else { return nil }
        return API(base: base, id: health.id)
    }

    struct Health: Decodable { let status: String, service: String?, id: String? }

    static func healthy(_ data: Data, named: Bool) -> Health? {
        guard let health = try? JSONDecoder().decode(Health.self, from: data), health.status == "ok" else { return nil }
        if health.service == "lifelist", health.id != nil { return health }
        return named && health.service == nil ? health : nil
    }

    /// 做到的和还没做的都在里面
    func items() async throws -> [Item] {
        struct Answer: Decodable { let items: [Item] }
        var request = URLRequest(url: URL(string: "/api/items", relativeTo: base)!)
        request.timeoutInterval = 4
        return try JSONDecoder().decode(Answer.self, from: await send(request)).items
    }

    func create(_ title: String, done: Bool) async throws -> Item {
        var request = URLRequest(url: URL(string: "/api/items", relativeTo: base)!)
        request.httpMethod = "POST"
        request.timeoutInterval = 6
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(["title": title, "status": done ? "done" : "open"])
        return try JSONDecoder().decode(Item.self, from: await send(request))
    }

    /// 我在这台 Mac 上的编号
    func me() async throws -> Int {
        struct Answer: Decodable { let id: Int }
        var request = URLRequest(url: URL(string: "/api/me", relativeTo: base)!)
        request.timeoutInterval = 4
        return try JSONDecoder().decode(Answer.self, from: await send(request)).id
    }

    func finish(_ id: Int) async throws -> Item {
        var request = URLRequest(url: URL(string: "/api/items/\(id)", relativeTo: base)!)
        request.httpMethod = "PATCH"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(["status": "done"])
        return try JSONDecoder().decode(Item.self, from: await send(request))
    }

    /// 0 没有，1 有一点。更细的在网页的清单里选
    func regret(_ id: Int, level: Int) async throws -> Item {
        var request = URLRequest(url: URL(string: "/api/items/\(id)", relativeTo: base)!)
        request.httpMethod = "PATCH"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(["regret_level": level])
        return try JSONDecoder().decode(Item.self, from: await send(request))
    }

    func letGo(_ id: Int) async throws {
        var request = URLRequest(url: URL(string: "/api/items/\(id)", relativeTo: base)!)
        request.httpMethod = "DELETE"
        _ = try await send(request)
    }

    /// 一段 WAV 换成文字和说话的样子
    func listen(_ wav: Data) async throws -> Heard {
        var request = URLRequest(url: URL(string: "/api/listen", relativeTo: base)!)
        request.httpMethod = "POST"
        request.timeoutInterval = 180 // 第一次要等模型加载
        request.setValue("audio/wav", forHTTPHeaderField: "Content-Type")
        request.httpBody = wav
        return try JSONDecoder().decode(Heard.self, from: await send(request))
    }

    func talk(_ text: String, history: [Talk.Turn]) -> AsyncThrowingStream<TalkReader.Piece, Error> {
        struct Body: Encodable { let text: String, history: [Talk.Turn] }
        return AsyncThrowingStream { stream in
            let task = Task {
                do {
                    var request = URLRequest(url: URL(string: "/api/talk", relativeTo: base)!)
                    request.httpMethod = "POST"
                    request.timeoutInterval = 120
                    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
                    request.httpBody = try JSONEncoder().encode(Body(text: text, history: history))
                    let (bytes, response) = try await URLSession.shared.bytes(for: request)
                    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
                    guard status == 200 else {
                        var data = Data()
                        for try await byte in bytes.prefix(4096) { data.append(byte) }
                        throw Self.refusal(data, status: status)
                    }
                    var reader = TalkReader()
                    for try await line in bytes.lines { if let piece = reader.read(line) { stream.yield(piece) } }
                    stream.finish()
                } catch {
                    stream.finish(throwing: error)
                }
            }
            stream.onTermination = { _ in task.cancel() }
        }
    }

    /// 加入前要让人看到的一句话
    func welcome() async throws -> String {
        struct Answer: Decodable { let notice: String }
        return try JSONDecoder().decode(Answer.self, from: await send(URLRequest(url: URL(string: "/api/join", relativeTo: base)!))).notice
    }

    /// 返回令牌，由 PassBox 保管
    func join(_ name: String) async throws -> String {
        struct Answer: Decodable { let token: String }
        var request = URLRequest(url: URL(string: "/api/join", relativeTo: base)!)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpShouldHandleCookies = false
        request.httpBody = try JSONEncoder().encode(["name": name])
        return try JSONDecoder().decode(Answer.self, from: await send(request)).token
    }

    /// 离开，并删掉服务里自己的全部内容
    func leave() async throws {
        var request = URLRequest(url: URL(string: "/api/me", relativeTo: base)!)
        request.httpMethod = "DELETE"
        _ = try await send(request)
    }

    func file(_ media: Media) -> URL? { URL(string: media.url, relativeTo: base)?.absoluteURL }

    /// 数据库每有变化就来一次；断线时抛错，由调用方重连。
    func changes() -> AsyncThrowingStream<Void, Error> {
        AsyncThrowingStream { stream in
            let task = Task {
                do {
                    var request = URLRequest(url: URL(string: "/api/events", relativeTo: base)!)
                    request.timeoutInterval = 40 // 服务端每 15 秒会报一次平安
                    let (bytes, _) = try await URLSession.shared.bytes(for: request)
                    for try await line in bytes.lines where line == "event: change" { stream.yield() }
                    stream.finish()
                } catch {
                    stream.finish(throwing: error)
                }
            }
            stream.onTermination = { _ in task.cancel() }
        }
    }

    func send(_ request: URLRequest) async throws -> Data {
        let data: Data, response: URLResponse
        do {
            (data, response) = try await URLSession.shared.data(for: request)
        } catch {
            throw Failure.unreachable
        }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200 ..< 300).contains(status) else { throw Self.refusal(data, status: status) }
        return data
    }

    static func refusal(_ data: Data, status: Int = 0) -> Failure {
        // 模型没装好的原因是说给搭服务的人听的，这里只说接下来能怎么办
        if status == 501 { return .refused(message: "这台 Mac 现在还听不了，也聊不了。可以自己写，一样会留下来。", support: false) }
        struct Problem: Decodable {
            struct Detail: Decodable { let code: String, message: String }
            let detail: Detail
        }
        let detail = try? JSONDecoder().decode(Problem.self, from: data).detail
        if detail?.code == "join_first" { return .joinFirst }
        return .refused(message: detail?.message ?? "没有存下来，请再试一次。", support: detail?.code == "support_notice")
    }
}
