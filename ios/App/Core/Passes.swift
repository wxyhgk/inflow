import Foundation

/// 加入后拿到的令牌，按服务的 id 存：Mac 换了地址仍认得，换了别的 Mac 就不会发过去。
struct Passes: Codable, Equatable {
    private(set) var byID: [String: String] = [:]
    private(set) var byHost: [String: String] = [:] // 旧版本按地址存的，第一次连上时搬走

    /// 没有 id 的服务认不准，不给令牌
    mutating func token(id: String?, host: String?) -> String? {
        guard let id else { return nil }
        if byID[id] == nil, let host, let old = byHost.removeValue(forKey: host) { byID[id] = old }
        return byID[id]
    }

    mutating func keep(_ token: String?, id: String) { byID[id] = token }
    mutating func adopt(_ token: String, host: String) { byHost[host] = token }
}

/// 令牌平时存在这里；确认了对面是谁，才放进 cookie，请求和图片自动带上，视频见 LampDetail。
@MainActor
enum PassBox {
    private static let cookie = "lifelist_person"
    private static let key = "passes"
    private static var jar: HTTPCookieStorage { .shared }

    private static var passes: Passes = {
        var saved = UserDefaults.standard.data(forKey: key).flatMap { try? JSONDecoder().decode(Passes.self, from: $0) } ?? Passes()
        // 现在的 cookie 不落盘，刚启动就有的都是旧版本留下的
        for old in jar.cookies ?? [] where old.name == cookie {
            saved.adopt(old.value, host: old.domain)
            jar.deleteCookie(old)
        }
        return saved
    }()

    /// 每次确认对面身份后调用：换上它的令牌，没有就清空
    static func enter(_ api: API) {
        let token = passes.token(id: api.id, host: api.base.host())
        save()
        show(token, to: api)
    }

    static func close() {
        for old in jar.cookies ?? [] where old.name == cookie { jar.deleteCookie(old) }
    }

    static func keep(_ token: String?, for api: API) {
        if let id = api.id { passes.keep(token, id: id) }
        save()
        show(token, to: api)
    }

    static func has(_ api: API) -> Bool { api.id.map { passes.byID[$0] != nil } ?? false }

    private static func show(_ token: String?, to api: API) {
        close()
        guard let token, let host = api.base.host(),
              let fresh = HTTPCookie(properties: [.name: cookie, .value: token, .domain: host, .path: "/"]) else { return }
        jar.setCookie(fresh)
    }

    private static func save() { UserDefaults.standard.set(try? JSONEncoder().encode(passes), forKey: key) }
}
