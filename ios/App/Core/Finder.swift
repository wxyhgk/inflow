import Foundation
import Network

/// 在同一个 Wi-Fi 里找正在运行的 LifeList（Bonjour 服务 `_lifelist._tcp`，由 `run.py --lan` 广播）。
@MainActor @Observable
final class Finder {
    struct Server: Identifiable, Equatable {
        let name: String
        let endpoint: NWEndpoint
        var id: String { name }
    }

    enum Decision: Equatable { case wait, connect, ask }

    private(set) var found: [Server] = []
    private(set) var denied = false // 没有「本地网络」权限
    @ObservationIgnored private(set) var since: Date?
    @ObservationIgnored private var browser: NWBrowser?

    /// 只有一台就直接连；有几台由人来选。先等一会儿，免得把先冒出来的那台当成唯一一台。
    nonisolated static func decide(count: Int, waited: TimeInterval) -> Decision {
        if count > 1 { return .ask }
        return count == 1 && waited >= 1.5 ? .connect : .wait
    }

    var decision: Decision { Self.decide(count: found.count, waited: since.map { Date.now.timeIntervalSince($0) } ?? 0) }

    func start() {
        guard browser == nil else { return }
        let next = NWBrowser(for: .bonjour(type: "_lifelist._tcp", domain: nil), using: NWParameters())
        next.browseResultsChangedHandler = { [weak self] results, _ in
            MainActor.assumeIsolated {
                guard let self else { return }
                self.found = results.compactMap { result in
                    guard case let .service(name, _, _, _) = result.endpoint else { return nil }
                    return Server(name: name, endpoint: result.endpoint)
                }.sorted { $0.name < $1.name }
                self.since = self.found.isEmpty ? nil : self.since ?? .now
            }
        }
        next.stateUpdateHandler = { [weak self] state in
            MainActor.assumeIsolated {
                guard let self else { return }
                switch state {
                case let .waiting(error), let .failed(error):
                    if case .dns(-65570) = error { self.denied = true } // kDNSServiceErr_PolicyDenied
                    if case .failed = state { self.stop() } // 下一轮会重新开始找
                case .ready: self.denied = false
                default: break
                }
            }
        }
        next.start(queue: .main)
        browser = next
    }

    func stop() {
        browser?.cancel()
        browser = nil
        found = []
        since = nil
    }

    /// 服务名换成能访问的地址
    nonisolated static func address(of server: Server) async -> URL? {
        let parameters = NWParameters.tcp
        (parameters.defaultProtocolStack.internetProtocol as? NWProtocolIP.Options)?.version = .v4
        let connection = NWConnection(to: server.endpoint, using: parameters)
        defer { connection.cancel() }
        let answers = AsyncStream<URL?> { stream in
            connection.stateUpdateHandler = { state in
                switch state {
                case .ready:
                    if case let .hostPort(.ipv4(ip), port) = connection.currentPath?.remoteEndpoint {
                        stream.yield(url(ip: "\(ip)", port: port.rawValue))
                    } else {
                        stream.yield(nil)
                    }
                case .failed, .cancelled: stream.yield(nil)
                default: break
                }
            }
            connection.start(queue: .global())
            DispatchQueue.global().asyncAfter(deadline: .now() + 4) { stream.yield(nil) }
        }
        for await answer in answers { return answer }
        return nil
    }

    /// 地址后面可能带着网卡名，例如 192.168.1.5%en0
    nonisolated static func url(ip: String, port: UInt16) -> URL? {
        ip.split(separator: "%").first.flatMap { URL(string: "http://\($0):\(port)") }
    }
}
