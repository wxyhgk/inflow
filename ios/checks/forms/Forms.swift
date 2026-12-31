import Foundation

private struct Tree: Decodable { let count: Int, nodes: [[Double]], branches: [[Int]] }

func run() throws {
    for tree in try input([Tree].self) {
        let mine = Growth.layout(tree.count)
        let same = mine.nodes.count == tree.nodes.count && zip(mine.nodes, tree.nodes).allSatisfy {
            abs($0.x - $1[0]) < 1e-6 && abs($0.y - $1[1]) < 1e-6 && $0.parent == Int($1[2]) && abs($0.r - $1[3]) < 1e-9
        }
        check("\(tree.count) 件事的树与前端一致（\(mine.nodes.count) 个点）", same && mine.branches.map(\.path) == tree.branches)
    }

    let layouts = (0 ... 40).map(Growth.layout)
    check("n 件事的树是 n+1 件的前缀", zip(layouts, layouts.dropFirst()).allSatisfy { a, b in
        zip(a.nodes, b.nodes).allSatisfy { $0.x == $1.x && $0.y == $1.y && $0.parent == $1.parent }
            && a.branches.map(\.path) == b.branches.dropLast().map(\.path)
    })
    check("光的路从根走到梢头，一步不断", layouts.dropFirst().allSatisfy { layout in
        let path = layout.route(to: layout.branches.count - 1)
        return path.first == 0 && path.last == layout.branches.last!.tip && zip(path, path.dropFirst()).allSatisfy { layout.nodes[$1].parent == $0 }
    })
}
