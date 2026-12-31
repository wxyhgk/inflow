import Foundation

/// 从一句话里认出该挂哪盏灯。和前端、后端同一份目录、同一条规则：命中的词越长越准，一样长取靠前的。
struct Scenes {
    struct Icon: Decodable {
        let key: String
        let label: String
        let words: [String]
    }

    let icons: [Icon]

    init(json: Data) throws { icons = try JSONDecoder().decode([Icon].self, from: json) }

    func icon(for text: String) -> String {
        var best = "sprout", length = 0
        for icon in icons {
            for word in icon.words where word.utf16.count > length && text.contains(word) {
                (best, length) = (icon.key, word.utf16.count)
            }
        }
        return best
    }

    func label(_ key: String) -> String { icons.first { $0.key == key }?.label ?? "" }
}
