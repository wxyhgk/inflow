import Foundation

/// 一份惊喜。自己没拆之前 inside 是空的，准备的人也一样。规则和说法与网页的 `surprises/surprises.js` 相同。
struct Surprise: Decodable, Identifiable, Equatable {
    struct Inside: Decodable, Equatable {
        struct Part: Decodable, Equatable { var title: String, by: Int, icon: String }

        var form: String
        var name: String
        var seed: Int
        var made_of: [Part]
    }

    var id: Int
    var made_by: Person
    var opened_by: [Int]
    var inside: Inside?

    /// 上一份至少有一位别人拆开了，才能准备下一份；服务也是这么算的
    static func canWrap(_ all: [Surprise], in bond: Bond) -> Bool {
        all.allSatisfy { one in bond.people.contains { one.opened_by.contains($0.user.id) } }
    }

    /// 它是用哪两件事做的。后来藏起来的事会少掉
    func madeOf(_ me: Person, in bond: Bond) -> String {
        guard let parts = inside?.made_of, !parts.isEmpty else { return "做它的那些事，现在不给看了。" }
        let words = parts.map { part in
            let other = bond.people.first { $0.user.id == part.by }?.user.display_name
            return (part.by == me.id ? "我的" : other.map { " \($0) 的" } ?? "") + "「\(part.title)」"
        }
        return "它是用\(words.joined(separator: "和"))做的。"
    }

    /// 除了我，还有谁拆开了
    func openedBy(in bond: Bond) -> [String] { bond.people.filter { opened_by.contains($0.user.id) }.map(\.user.display_name) }

    /// 别人准备好、我还没拆的
    static func fresh(_ all: [Surprise], _ me: Person) -> [Surprise] { all.filter { $0.made_by.id != me.id && $0.inside == nil } }
}

extension API {
    func surprises(_ bond: Int) async throws -> [Surprise] {
        struct Answer: Decodable { let surprises: [Surprise] }
        var request = URLRequest(url: URL(string: "/api/bonds/\(bond)/surprises", relativeTo: base)!)
        request.timeoutInterval = 6
        return try JSONDecoder().decode(Answer.self, from: await send(request)).surprises
    }

    func wrap(_ bond: Int) async throws -> Surprise { try await make("/api/bonds/\(bond)/surprises") }
    func unwrap(_ id: Int, in bond: Int) async throws -> Surprise { try await make("/api/bonds/\(bond)/surprises/\(id)/open") }

    private func make(_ path: String) async throws -> Surprise {
        var request = URLRequest(url: URL(string: path, relativeTo: base)!)
        request.httpMethod = "POST"
        request.timeoutInterval = 6
        return try JSONDecoder().decode(Surprise.self, from: await send(request))
    }
}
