import Foundation

struct Item: Decodable, Identifiable, Equatable {
    struct Scene: Decodable, Equatable { let icon: String }

    var id: Int
    var title: String
    var note: String
    var status: String?
    var regret_level: Int?
    var completed_on: String?
    var created_at: String?
    var scene: Scene?
    var media: [Media]?

    var done: Bool { status != "open" }
    var regretted: Bool { (regret_level ?? 0) > 0 }
}

struct Media: Decodable, Identifiable, Equatable {
    var id: Int
    var kind: String
    var url: String
    var caption: String
    var credit: String
    var source_url: String

    /// 来源链接只认 http / https
    var source: URL? {
        guard let url = URL(string: source_url), ["http", "https"].contains(url.scheme) else { return nil }
        return url
    }
}
