import SwiftUI
import UIKit

/// 岛上的一块牌子
struct Board: Equatable {
    enum Target: Equatable { case area(Int), item(Int) }

    var box: CGRect
    var text: String
    var size: Double
    var target: Target
    var dot: Int? // 这片地的颜色
    var open = false // 还没做的，淡一点
}

/// 摆牌子：摆得下才摆，先来的先占。和网页的 frontend/src/forms/town/signs.js 同一套规则。
struct Shelf {
    struct Area { var land: Int, name: String, color: Int, count: Int, at: CGPoint }
    struct Title { var id: Int, text: String, done: Bool, at: CGPoint, far: Double } // far：离画面中间多远

    static let ink = 0x1B1D2A, fill = 0xFFFFFF
    static let area = 12.5, title = 12.0
    static let most = 14 // 标题最多几个字

    let width: Double
    let top: Double // 上下给标题和光球让出来
    let foot: Double
    let measure: (String, Double) -> Double
    private(set) var boards: [Board] = []

    init(width: Double, top: Double, foot: Double, measure: @escaping (String, Double) -> Double) {
        (self.width, self.top, self.foot, self.measure) = (width, top, foot, measure)
    }

    /// 一片地一块牌，件数多的先摆；挤了就上下挪一挪
    mutating func put(_ areas: [Area], size: Double) {
        for one in areas.enumerated().sorted(by: { ($1.element.count, $0.offset) < ($0.element.count, $1.offset) }).map(\.element) {
            put("\(one.name) · \(one.count)", one.at, size, .area(one.land), dot: one.color, tries: [0, -1, 1, -2, 2, -3, 3])
        }
    }

    /// 离画面中间近的先写。同名的只写一块，写上做了几次
    mutating func put(_ titles: [Title], size: Double) {
        let times = Dictionary(titles.map { ($0.text, 1) }, uniquingKeysWith: +)
        var written: Set<String> = []
        for one in titles.enumerated().sorted(by: { ($0.element.far, $0.offset) < ($1.element.far, $1.offset) }).map(\.element) {
            guard !one.text.isEmpty, !written.contains(one.text) else { continue }
            let long = one.text.unicodeScalars.count > Self.most
            let text = (long ? String(String.UnicodeScalarView(one.text.unicodeScalars.prefix(Self.most))) + "…" : one.text) + (times[one.text]! > 1 ? " × \(times[one.text]!)" : "")
            if put(text, one.at, size, .item(one.id), open: !one.done) { written.insert(one.text) }
        }
    }

    @discardableResult
    private mutating func put(_ text: String, _ at: CGPoint, _ size: Double, _ target: Board.Target, dot: Int? = nil, open: Bool = false, tries: [Double] = [0]) -> Bool {
        guard at.x >= -20, at.x <= width + 20 else { return false }
        let tall = size * 1.75
        let rows = tries.map { at.y - tall / 2 + $0 * tall }.filter { $0 >= top && $0 + tall <= foot }
        guard !rows.isEmpty else { return false }
        let long = measure(text, size) + size * (dot == nil ? 1.2 : 2.1)
        for y in rows {
            let box = CGRect(x: min(width - long - 6, max(6, at.x - long / 2)), y: y, width: long, height: tall)
            if boards.contains(where: { box.minX < $0.box.maxX + 4 && $0.box.minX < box.maxX + 4 && box.minY < $0.box.maxY + 3 && $0.box.minY < box.maxY + 3 }) { continue }
            boards.append(Board(box: box, text: text, size: size, target: target, dot: dot, open: open))
            return true
        }
        return false
    }
}

/// 把牌子画出来：远看一片地一块牌，走近了楼下写标题。界面退场、说话、上演的时候都收起来。
final class Signs: Layer {
    /// 这么几件以内，不分片，直接写标题
    static let few = 8

    private weak var form: TownForm?
    private(set) var boards: [Board] = []
    private var close = false // 现在写的是标题
    private var seen = 0.0
    private var widths: [String: Double] = [:]

    init(_ form: TownForm) { self.form = form }

    /// 远看的牌子正摆着
    var far: Bool { boards.contains { $0.dot != nil } }

    func board(at point: CGPoint) -> Board? { boards.first { $0.box.insetBy(dx: -6, dy: -9).contains(point) } }

    func draw(_ g: GraphicsContext, _ stage: Stage, _ dt: Double) {
        boards = []
        guard let form else { return }
        let want = form.near || form.planned.count <= Self.few
        if seen < 0.02 { close = want }
        let ready = stage.show == nil && !stage.holding && close == want && (seen > 0.02 || form.settled)
        seen += ((ready ? 1 : 0) - seen) * (stage.still ? 1 : 1 - exp(-dt * 11))
        let alpha = seen * stage.awake
        guard alpha > 0.02 else { return }

        var shelf = Shelf(width: stage.size.width, top: 188, foot: stage.orb.y - 56, measure: width)
        let scale = min(1.5, UIFontMetrics(forTextStyle: .footnote).scaledValue(for: 1))
        if close { shelf.put(form.titles, size: Shelf.title * scale) } else { shelf.put(form.areas, size: Shelf.area * scale) }
        boards = shelf.boards

        for board in boards {
            var g = g
            g.opacity = alpha * (board.open ? 0.78 : 0.94)
            g.fill(Path(roundedRect: board.box, cornerRadius: board.box.height / 2), with: .color(Color(hex: UInt32(Shelf.fill))))
            g.opacity = alpha
            var x = board.box.minX + board.size * 0.6
            if let dot = board.dot {
                let r = board.size * 0.34
                g.fill(Path(ellipseIn: CGRect(x: x + board.size * 0.3 - r, y: board.box.midY - r, width: r * 2, height: r * 2)), with: .color(Color(hex: UInt32(dot))))
                x += board.size * 0.9
            }
            g.draw(Text(verbatim: board.text).font(.system(size: board.size, weight: .semibold)).foregroundStyle(Color(hex: UInt32(Shelf.ink))), at: CGPoint(x: x, y: board.box.midY), anchor: .leading)
        }
    }

    private func width(_ text: String, _ size: Double) -> Double {
        let key = "\(size) \(text)"
        if let known = widths[key] { return known }
        let wide = (text as NSString).size(withAttributes: [.font: UIFont.systemFont(ofSize: size, weight: .semibold)]).width
        widths[key] = wide
        return wide
    }
}
