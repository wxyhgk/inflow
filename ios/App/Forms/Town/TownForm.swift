import SwiftUI
import simd

/// 岛屿小镇：一个人一座岛，做到的是楼，没做到的是亮着灯的地基。和网页长出同一座城。
/// 这里管清单、镜头和谁在长；怎么算在 TownMaker，怎么画在 Painter。
final class TownForm: Form {
    let id = "town"
    let name = "岛屿小镇"
    let painter: Painter
    var redraw: () -> Void = {}

    private let maker: TownMaker
    private(set) var camera = Camera()
    private(set) var plan: TownPlan?
    private(set) var planned: [TownItem] = [] // plan 是照哪份清单算的
    private lazy var signs = Signs(self)
    private var sky = Sky.at(Sky.hour)
    private var wanted: [TownItem]? // 已经交给 maker 的清单
    private var seed = 0
    private var city: Painter.City? // 正在画的
    private var next: Painter.City? // 算好了，等光落到广场再换上
    private var before: Painter.City? // 换上之前的，旧路和地基还要用
    private var rising: [Int: Double] = [:] // 第几份从什么时候开始长
    private var emerging: Double? // 地面从什么时候开始变
    private var moving = false
    private var stale = true
    private var framed = false
    private var starring = false // 上一帧还在演

    init?() {
        let files = Bundle.main
        guard let code = files.url(forResource: "town.core", withExtension: "js"), let painter = Painter(style: files.url(forResource: "town", withExtension: "json")) else { return nil }
        self.painter = painter
        maker = TownMaker(source: code)
    }

    func tally(year: Int, done: Int, waiting: Int) -> String {
        if done + waiting == 0 { return "这座岛还空着。想说的时候，再说。" }
        return [done > 0 ? "\(done) 栋楼" : nil, waiting > 0 ? "\(waiting) 块亮着灯的空地" : nil].compactMap(\.self).joined(separator: "，") + "。"
    }

    let choice = "做到了，盖一栋楼；还没做，先留一块亮着灯的地。"
    let ready = "有了一块地，灯亮着。"

    func pick(_ items: [Item], year: Int) -> [Item] { Self.shown(items, year: year) }
    static func shown(_ items: [Item], year: Int) -> [Item] { Picks.everything(items) } // 不看年份

    var layers: [any Layer] { [signs] }
    func scenery(_ stage: Stage, tapped: @escaping (CGPoint) -> Void) -> AnyView? { AnyView(TownView(form: self, stage: stage, tapped: tapped)) }
    var bright: Bright { Bright(top: sky.night < 0.5 && sky.warm < 0.6, foot: sky.night < 0.5) }
    func ending() -> any Act { Rise() }

    // MARK: 清单

    func settle(_ stage: Stage) {
        var lamps = stage.lamps
        if let show = stage.show {
            if stage.showing < lamps.count { lamps[stage.showing] = show.lamp } else { lamps.append(show.lamp) }
        }
        let items = lamps.map { TownItem(id: $0.id, key: $0.icon, title: $0.title, done: $0.done) }
        guard items != wanted || stage.seed != seed else { return }
        (wanted, seed) = (items, stage.seed)
        let painter = painter
        MainActor.assumeIsolated {
            maker.make(items, seed: seed) { [weak self, weak stage] plan in
                guard let self, let stage else { return }
                // 没有自己挪过镜头的，跟着岛变大往后退
                if let old = self.plan, stage.show == nil, camera.goal == Camera.home(old, in: camera.size) { camera.goal = Camera.home(plan, in: camera.size) }
                (self.plan, planned) = (plan, items)
                frame(stage)
                stage.wake()
            } model: { [weak self, weak stage] model in
                guard let self, let stage, let city = painter.load(model) else { return }
                next = city
                stage.wake()
            }
        }
    }

    /// 换上算好的城：新来的、变了样的，从地里长出来
    private func swap(_ stage: Stage) {
        guard let next, stage.show == nil || (stage.show?.grown ?? 0) > 0 else { return }
        let old = city
        (before, city, self.next) = (old, next, nil)
        rising = [:]
        stale = true
        guard !stage.still else {
            painter.start(from: nil)
            return emerging = nil
        }
        painter.start(from: old?.model.shore.resampled(to: next.model.shore.span) ?? next.model.shore.sunk)
        emerging = stage.time
        let was = Dictionary(uniqueKeysWithValues: (old?.model.items ?? []).map { ($0.id, $0) })
        for (index, part) in next.model.parts.enumerated() {
            guard let step = part.step, step != fresh(stage) else { continue }
            let item = next.model.items[step]
            // 树和山只跟着这件事是哪一类走
            let known = part.id == nil ? was[item.id]?.key == item.key : was[item.id] == item
            // 刚打开时，从广场往外一圈圈冒出来
            if !known { rising[index] = stage.time + (old == nil ? 0.25 + Double(simd_length(part.base)) * 0.07 : 0) }
        }
    }

    /// 正在演的那件，前提是画面上的城里已经有它
    private func fresh(_ stage: Stage) -> Int? {
        guard let show = stage.show, let city else { return nil }
        return city.model.items.firstIndex { $0.id == show.lamp.id && $0.done == show.lamp.done }
    }

    // MARK: 每一帧

    func busy(_ stage: Stage) -> Bool { moving || next != nil || emerging != nil || !rising.isEmpty }

    func step(_ stage: Stage, _ dt: Double) {
        if camera.size != stage.size { framed = false }
        frame(stage)
        // 一开口，天就暗下来；光落了地，再亮回去
        let show = stage.show
        let dark = stage.holding || (show.map { $0.grown < 0.02 && $0.open == 0 } ?? false)
        var goal = Sky.at(Sky.hour)
        if dark { (goal.night, goal.warm) = (1, 0) }
        let was = sky
        let dawning = sky.follow(goal, stage.still ? 1 : 1 - exp(-dt * 3.2))
        if sky != was { stale = true }

        if (show != nil) != starring {
            starring = show != nil
            if !starring, let plan { camera.goal = Camera.home(plan, in: stage.size) }
        }
        if show != nil, let plan, stage.showing < plan.spots.count, plan.spots.count == wanted?.count {
            let spot = plan.spots[stage.showing], home = Camera.home(plan, in: stage.size)
            camera.goal = Camera.Pose(x: spot.x * 0.72, y: spot.y * 0.72, dist: min(home.dist, max(13, home.dist * 0.58)))
        }
        moving = camera.step(dt, still: stage.still) || dawning
        camera.look(in: stage.size)

        swap(stage)
        compose(stage)
        redraw()
    }

    private func frame(_ stage: Stage) {
        guard let plan, stage.size.width > 1, !framed else { return }
        framed = true
        camera.goal = Camera.home(plan, in: stage.size)
        camera.now = camera.goal
    }

    private func compose(_ stage: Stage) {
        guard let city else { return }
        let (show, fresh) = (stage.show, fresh(stage))
        var pieces: [Painter.Piece] = []
        func add(_ piece: Painter.Piece) {
            // 不动的接成几大段，一次画完
            if let last = pieces.last, last.city === piece.city, last.first + last.count == piece.first, last.stretch == [1, 1], piece.stretch == [1, 1], last.reach == piece.reach {
                pieces[pieces.count - 1].count += piece.count
            } else {
                pieces.append(piece)
            }
        }
        for (index, part) in city.model.parts.enumerated() {
            var piece = Painter.Piece(city: city, first: part.first, count: part.count, base: part.base, axis: part.axis)
            var tall = 1.0
            if let fresh, part.step == fresh {
                tall = show?.open ?? 1
            } else if let since = rising[index] {
                tall = Rise.spring(stage.time - since)
                if stage.time - since >= Rise.length { rising[index] = nil }
            } else if part.step == nil, part.id == nil, index == city.model.parts.count - 1, fresh != nil, before != nil {
                piece.reach = Float((show?.grown ?? 1) * (city.model.plan.radius + 1)) // 路跟着光往外伸
            }
            if tall != 1 {
                let (wide, high) = Rise.squash(tall)
                piece.stretch = SIMD2(Float(wide), Float(high))
            }
            add(piece)
        }
        if let before, let fresh {
            // 新路还没伸到的地方，旧路一直在；楼冒头之前，地基也还在
            if let roads = before.model.parts.last { add(Painter.Piece(city: before, first: roads.first, count: roads.count)) }
            let id = city.model.items[fresh].id
            if show?.open == 0, let base = before.model.parts.first(where: { $0.id == id }) { add(Painter.Piece(city: before, first: base.first, count: base.count)) }
        } else if show == nil {
            before = nil
        }

        var grown = 1.0
        if let since = emerging {
            grown = fresh == nil ? smooth((stage.time - since) / 0.9) : smooth(show?.grown ?? 1)
            if show == nil, stage.time - since >= 0.9 {
                emerging = nil
                painter.start(from: nil)
                grown = 1
            }
        }
        let changed = stale || fresh != nil || !rising.isEmpty || painter.scene?.changed == true || painter.scene?.pieces.count != pieces.count
        stale = !rising.isEmpty || fresh != nil // 站稳之后还要再画一次影子
        painter.scene = Painter.Scene(city: city, pieces: pieces, grown: grown, lamps: fresh == nil ? city : before ?? city, glow: before == nil ? grown : 1, sky: sky, lens: camera.lens, time: stage.air, changed: changed)
    }

    // MARK: 位置

    private func point(_ x: Double, _ y: Double, _ z: Double = 0) -> CGPoint { camera.project(SIMD3(x, y, z)).at }

    func root(_ stage: Stage) -> CGPoint { point(0, 0) }

    func route(_ stage: Stage) -> [CGPoint] {
        guard let plan, stage.showing < plan.routes.count else { return [] }
        return plan.routes[stage.showing].map { point($0[0], $0[1]) }
    }

    func spot(_ index: Int, _ stage: Stage) -> Spot {
        guard let plan, index < plan.spots.count else { return Spot(center: root(stage), radius: 20) }
        let plot = plan.spots[index]
        let (at, k) = camera.project(SIMD3(plot.x, plot.y, 0.34 * plot.size))
        return Spot(center: at, radius: max(9, k * 0.46 * plot.size))
    }

    func hit(_ point: CGPoint, _ stage: Stage) -> Int? {
        var id = city?.model.hit(from: camera.lens.eye, along: camera.ray(point))
        if case let .item(written) = signs.board(at: point)?.target { id = written }
        return stage.lamps.firstIndex { $0.id == id }
    }

    // MARK: 一片一片的地

    private static let tiny = 20.0 // 楼在画面上的半径小于这么多，就点不准

    /// 楼都站稳了，可以摆牌子了
    var settled: Bool { city != nil && rising.isEmpty }
    /// 镜头不在全景
    var near: Bool { plan.map { camera.strayed(from: Camera.home($0, in: camera.size), $0.radius) } ?? false }

    var areas: [Shelf.Area] {
        (plan?.areas ?? []).map { Shelf.Area(land: $0.land, name: $0.name, color: $0.color, count: $0.count, at: point($0.x, $0.y, 1.1)) }
    }

    var titles: [Shelf.Title] {
        let middle = camera.middle
        return zip(planned, plan?.spots ?? []).map { item, spot in
            let (at, k) = camera.project(SIMD3(spot.x, spot.y, 0))
            return Shelf.Title(id: item.id, text: item.title, done: item.done, at: CGPoint(x: at.x, y: at.y + k * 0.52 * spot.size), far: hypot(at.x - middle.x, at.y - middle.y))
        }
    }

    var walk: Walk {
        Walk(parts: (plan?.areas ?? []).map { Walk.Part(id: $0.land, name: $0.name, count: $0.count) }, near: near, whole: "看整座岛")
    }

    func enter(_ point: CGPoint, _ stage: Stage) -> Bool {
        if let board = signs.board(at: point) {
            guard case let .area(land) = board.target else { return false }
            visit(land, stage)
            return true
        }
        // 楼小得点不准时，先走进它那片地
        guard signs.far, let index = hit(point, stage), spot(index, stage).radius < Self.tiny,
              let area = plan?.areas.first(where: { $0.items.contains(index) }) else { return false }
        visit(area.land, stage)
        return true
    }

    func visit(_ part: Int?, _ stage: Stage) {
        guard let plan else { return }
        let home = Camera.home(plan, in: stage.size)
        camera.goal = plan.areas.first { $0.land == part }.map { camera.inside($0, home: home) } ?? home
    }

    // MARK: 手指

    func turn(_ dx: Double, _ dy: Double) { camera.turn(dx, dy) }

    func slide(_ dx: Double, _ dy: Double) {
        guard let plan else { return }
        camera.slide(dx, dy, within: plan.radius)
    }

    func zoom(_ by: Double, at point: CGPoint) {
        guard let plan else { return }
        camera.zoom(by, at: point, home: Camera.home(plan, in: camera.size), within: plan.radius)
    }
}
