import Foundation

func run() throws {
    let ours = try Data(contentsOf: URL(fileURLWithPath: "App/Resources/scenes.json"))
    let shared = try Data(contentsOf: URL(fileURLWithPath: "../shared/scenes.json"))
    check("目录与 shared/scenes.json 相同（不同就重跑 make-assets.mjs）", ours == shared)

    let scenes = try Scenes(json: ours)
    let expected = try input([String: String].self)
    let wrong = expected.filter { scenes.icon(for: $0.key) != $0.value }
    check("\(expected.count) 句话认出的图标与前端一致 \(wrong.isEmpty ? "" : "\(wrong)")", wrong.isEmpty)

    for theme in Themes.all {
        let missing = scenes.icons.flatMap { icon in
            ["App/Resources", "Island"].map { "\($0)/Icons.xcassets/\(theme.icon(icon.key)).imageset/\(theme.icon(icon.key)).png" }
        }.filter { !FileManager.default.fileExists(atPath: $0) }
        check("主题「\(theme.name)」的图标齐全 \(missing.isEmpty ? "" : "缺 \(missing)")", missing.isEmpty)
    }
}
