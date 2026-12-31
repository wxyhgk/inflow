import Foundation

/// 一句诗或一句话。挑哪句由服务决定，这里只显示。
struct Quote: Decodable, Identifiable, Equatable {
    var id: String
    var text: String
    var author: String
    var work: String?
    var origin: String? // 外国句子的原文
    var translation: String? // 谁译的
    var verified: Bool

    /// 查不到出处的只写「网传」，不替它安一个作者
    var byline: String {
        guard verified else { return "网传" }
        return author + (work.flatMap { $0.isEmpty ? nil : "《\($0)》" } ?? "")
    }

    static func address(_ item: Int, skipping seen: [String], at base: URL) -> URL {
        var parts = URLComponents(url: base.appending(path: "api/items/\(item)/quote"), resolvingAgainstBaseURL: true)!
        if !seen.isEmpty { parts.queryItems = [URLQueryItem(name: "skip", value: seen.joined(separator: ","))] }
        return parts.url!
    }
}

extension API {
    private struct Answer: Decodable { let quote: Quote? }

    /// 没有合适的，或者这件事很沉重时，是 nil：什么也不显示，不用别的补
    static func quote(in data: Data) throws -> Quote? { try JSONDecoder().decode(Answer.self, from: data).quote }

    func quote(for item: Int, skipping seen: [String] = []) async throws -> Quote? {
        var request = URLRequest(url: Quote.address(item, skipping: seen, at: base))
        request.timeoutInterval = 4
        return try Self.quote(in: await send(request))
    }
}
