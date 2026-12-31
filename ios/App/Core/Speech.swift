import Foundation

/// 听到的字，和说话的样子
struct Heard: Decodable, Equatable {
    struct Tone: Decodable, Equatable {
        var energy, pace, pauses: Double?

        /// 只说听得见的快慢轻重，不猜心情
        var words: String? {
            var all: [String] = []
            if let pace { if pace < 0.33 { all.append("说得慢") } else if pace > 0.66 { all.append("说得快") } }
            if let energy { if energy < 0.33 { all.append("声音轻") } else if energy > 0.66 { all.append("声音响亮") } }
            if let pauses, pauses > 0.5 { all.append("停顿比较多") }
            return all.isEmpty ? nil : all.joined(separator: "，")
        }
    }

    var text: String
    var tone: Tone?
}

/// 对话接口一行一行送来的内容
struct TalkReader {
    enum Piece: Equatable {
        case text(String)
        case done(support: Bool)
        case failed(String)
    }

    private struct Body: Decodable { let text: String?, support: Bool?, message: String? }
    private var event = ""

    mutating func read(_ line: String) -> Piece? {
        if line.hasPrefix("event:") {
            event = line.dropFirst(6).trimmingCharacters(in: .whitespaces)
            return nil
        }
        guard line.hasPrefix("data:"), let body = try? JSONDecoder().decode(Body.self, from: Data(line.dropFirst(5).utf8)) else { return nil }
        defer { event = "" }
        switch event {
        case "done": return .done(support: body.support == true)
        case "error": return .failed(body.message ?? "这句没有说完，请再说一遍。")
        default: return body.text.map { .text($0) }
        }
    }
}

/// 和 AI 聊几句。对话只在这里，关上就没了；聊几轮就停，不劝人多聊。
@MainActor @Observable
final class Talk {
    struct Turn: Codable, Equatable, Identifiable {
        var id = UUID()
        let role: String
        var content: String

        enum CodingKeys: CodingKey { case role, content }
    }

    static let rounds = 4

    let api: API
    private(set) var turns: [Turn] = []
    private(set) var waiting = false
    private(set) var support = false
    private(set) var problem: String?
    var draft = ""

    init(api: API) { self.api = api }

    /// 自己说过几句，就算几轮
    var ended: Bool { support || (!waiting && problem == nil && turns.filter { $0.role == "user" }.count >= Self.rounds) }

    func say(_ text: String) async {
        let text = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, !waiting, !ended else { return }
        waiting = true
        problem = nil
        defer { waiting = false }
        let history = turns
        turns += [Turn(role: "user", content: text), Turn(role: "assistant", content: "")]
        let answer = turns.count - 1
        var finished = false
        do {
            for try await piece in api.talk(text, history: history) {
                switch piece {
                case let .text(more): turns[answer].content += more
                case let .done(needsSupport): (support, finished) = (needsSupport, true)
                case let .failed(message): problem = message
                }
            }
        } catch let API.Failure.refused(message, _) {
            problem = message
        } catch {
            problem = "和那台 Mac 断开了，这句没有回完。"
        }
        if Task.isCancelled { return }
        if !finished || turns[answer].content.isEmpty {
            // 没说完的这一轮不算数，把话还回去
            problem = problem ?? "这句没有回完，请再说一遍。"
            turns = history
            draft = text
        }
    }
}

/// 「后来去做了吗？」一天最多问一件
enum Later {
    /// 按手机所在的时区算是哪一天；服务给的时间是 UTC
    static func day(_ time: String) -> String {
        guard let date = try? Date.ISO8601FormatStyle(includingFractionalSeconds: time.contains(".")).parse(time) else { return String(time.prefix(10)) }
        return day(date)
    }

    static func day(_ date: Date) -> String { date.formatted(Date.ISO8601FormatStyle(timeZone: .current).year().month().day()) }

    static func due(last: String?, today: String) -> Bool { last != today }

    /// 今天刚写下的不问；其余的按日子轮着来
    static func pick(_ open: [Item], today: String, day: Int) -> Item? {
        let old = open.filter { self.day($0.created_at ?? "") != today }.sorted { $0.id < $1.id }
        return old.isEmpty ? nil : old[day % old.count]
    }
}
