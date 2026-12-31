/// 能选的形式，第一个是默认的。
enum Forms {
    static let all: [(id: String, name: String, make: () -> any Form)] = [
        ("town", "岛屿小镇", { TownForm() as (any Form)? ?? TreeForm() }), // 画不了 Metal 就用树
        ("tree", "小树", { TreeForm() }),
    ]

    static func make(_ id: String) -> any Form { (all.first { $0.id == id } ?? all[0]).make() }
}
