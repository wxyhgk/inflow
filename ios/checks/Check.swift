import Foundation

/// 每个模块写一个 `func run() throws`，由 run.sh 分别编译运行。
var failures = 0

func check(_ name: String, _ ok: Bool) {
    print(ok ? "  通过" : "  失败", name)
    if !ok { failures += 1 }
}

func input<T: Decodable>(_ type: T.Type) throws -> T {
    try JSONDecoder().decode(T.self, from: FileHandle.standardInput.readDataToEndOfFile())
}

@main
enum Main {
    static func main() throws {
        try run()
        exit(failures == 0 ? 0 : 1)
    }
}
