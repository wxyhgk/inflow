import Foundation

extension API {
    private struct Bonds: Decodable { let bonds: [Bond] }
    private struct Left: Decodable { let bond: Bond? }
    private struct Nearby: Decodable { let people: [Neighbour] }
    private struct Hellos: Decodable { let connections: [Hello] }
    private struct Start: Encodable { let kind: String, people: [Int], name: String }

    private func ask<T: Decodable>(_ type: T.Type, _ path: String) async throws -> T {
        var request = URLRequest(url: URL(string: "/api/\(path)", relativeTo: base)!)
        request.timeoutInterval = 6
        return try JSONDecoder().decode(type, from: await send(request))
    }

    @discardableResult
    private func post(_ path: String, _ body: some Encodable) async throws -> Data {
        var request = URLRequest(url: URL(string: "/api/\(path)", relativeTo: base)!)
        request.httpMethod = "POST"
        request.timeoutInterval = 6
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(body)
        return try await send(request)
    }

    func bondsMe() async throws -> Person { try await ask(Person.self, "me") }
    func bonds() async throws -> [Bond] { try await ask(Bonds.self, "bonds").bonds }
    func nearby() async throws -> [Neighbour] { try await ask(Nearby.self, "nearby").people }
    /// 还没回应的招呼
    func hellos() async throws -> [Hello] {
        try await ask(Hellos.self, "connections").connections.filter { $0.incoming && $0.real && $0.status == "pending" }
    }

    func greet(_ person: Int) async throws { try await post("nearby/\(person)/hello", [String: String]()) }
    func respond(_ hello: Int, accept: Bool) async throws { try await post("connections/\(hello)/respond", ["accept": accept]) }

    func start(_ kind: Bond.Kind, _ people: [Int], name: String = "") async throws -> Bond {
        try JSONDecoder().decode(Bond.self, from: await post("bonds", Start(kind: kind.rawValue, people: people, name: name)))
    }

    func invite(_ person: Int, to bond: Int) async throws { try await post("bonds/\(bond)/invite", ["person": person]) }
    func answer(_ bond: Int, accept: Bool) async throws { try await post("bonds/\(bond)/answer", ["accept": accept]) }

    /// 返回留下的回忆；撤回的邀请什么也不留
    func part(_ bond: Int, hideMine: Bool) async throws -> Bond? {
        try JSONDecoder().decode(Left.self, from: await post("bonds/\(bond)/leave", ["hide_mine": hideMine])).bond
    }

    func putAway(_ bond: Int, _ on: Bool) async throws { try await post("bonds/\(bond)/put-away", ["on": on]) }
    func hide(_ item: Int, in bond: Int, _ on: Bool) async throws { try await post("bonds/\(bond)/items/\(item)/hidden", ["on": on]) }
}
