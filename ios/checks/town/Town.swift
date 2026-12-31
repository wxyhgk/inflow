import Foundation
import simd

private struct Answer: Decodable {
    struct Thing: Decodable { let id: Int, key: String, title: String, done: Bool }
    struct Town: Decodable {
        let items: [Thing], points: Int, corners: Int, parts: Int, lights: Int, every: Int
        let sample: [Double], tint: Int, spots: [[Double]], shore: [Float], grass: [Float], bounds: [Double], areas: [TownPlan.Area]
    }
    struct Board: Decodable { let box: [Double], text: String, area: Int?, item: Int?, dot: Int?, open: Bool }

    let named: [Thing], shelves: [[Board]], sign: [Double]

    let person: Int, life: [Item], everything: [Int], thisYear: [[Int]], map: [[Double]]
    let code: String, fresh: Bool, seed: Int, towns: [Town], skies: [[Double]], springs: [Double]
}

func run() throws {
    let answer = try input(Answer.self)
    check("town.core.js 和 lab/export 里的是同一份", answer.fresh)
    let maker = TownMaker(source: URL(fileURLWithPath: answer.code))

    // 过年：同一份清单，换一天再算
    func plan(on day: String) -> TownPlan? {
        let year = Int(day.prefix(4))!
        let lamps = TownForm.shown(answer.life, year: year).map { TownItem(id: $0.id, key: $0.scene!.icon, title: $0.title, done: $0.done) }
        return maker.plan(lamps, seed: Picks.seed(answer.person))
    }
    func same(_ plan: TownPlan?, _ spots: [[Double]]) -> Bool {
        plan?.spots.count == spots.count && zip(plan!.spots, spots).allSatisfy { abs($0.x - $1[0]) < 1e-9 && abs($0.y - $1[1]) < 1e-9 && abs($0.size - $1[2]) < 1e-9 }
    }
    let last = plan(on: "2026-12-31"), first = plan(on: "2027-01-01")
    check("所有年份的事都在城里，次序和网页一样", Picks.everything(answer.life).map(\.id) == answer.everything && answer.everything.count == 30)
    check("平面图和网页现在用的一样", same(last, answer.map))
    check("从 2026-12-31 到 2027-01-01，平面图不变", last != nil && first.map { same(last, $0.spots.map { [$0.x, $0.y, $0.size] }) } == true)
    check("小树还是只挂今年的，和网页一样", zip([2026, 2027], answer.thisYear).allSatisfy { Picks.doneThisYear(answer.life, $0).map(\.id) == $1 })

    // 牌子的摆法
    let named = answer.named.map { TownItem(id: $0.id, key: $0.key, title: $0.title, done: $0.done) }
    if let plan = maker.plan(named, seed: answer.seed) {
        func shelf() -> Shelf { Shelf(width: 402, top: 108, foot: 874) { text, _ in Double(text.unicodeScalars.count) * 11 } }
        func same(_ mine: [Board], _ web: [Answer.Board]) -> Bool {
            mine.count == web.count && zip(mine, web).allSatisfy { a, b in
                a.text == b.text && a.dot == b.dot && a.open == b.open && a.target == (b.area.map(Board.Target.area) ?? .item(b.item!))
                    && zip([a.box.minX, a.box.minY, a.box.width, a.box.height], b.box).allSatisfy { abs($0 - $1) < 1e-6 }
            }
        }
        var (far, close) = (shelf(), shelf())
        far.put(plan.areas.map { Shelf.Area(land: $0.land, name: $0.name, color: $0.color, count: $0.count, at: CGPoint(x: 201 + $0.x * 22, y: 400 - $0.y * 15 - 22)) }, size: Shelf.area)
        close.put(zip(named, plan.spots).map { item, spot in
            let at = CGPoint(x: 201 + spot.x * 40, y: 400 - spot.y * 30)
            return Shelf.Title(id: item.id, text: item.title, done: item.done, at: CGPoint(x: at.x, y: at.y + 40 * 0.52 * spot.size), far: hypot(at.x - 201, at.y - 400))
        }, size: Shelf.title)
        check("地名牌和网页摆得一样：\(far.boards.map(\.text).joined(separator: "，"))", same(far.boards, answer.shelves[0]))
        check("标题牌和网页摆得一样，同名的合成一块（\(close.boards.count) 块）", same(close.boards, answer.shelves[1]) && close.boards.contains { $0.text.contains(" × ") })
    }
    check("牌子的颜色和字号和网页一样", [Double(Shelf.ink), Double(Shelf.fill), Shelf.area, Shelf.title, Double(Shelf.most)] == answer.sign)

    for town in answer.towns {
        let items = town.items.map { TownItem(id: $0.id, key: $0.key, title: $0.title, done: $0.done) }
        let start = Date.now
        guard let plan = maker.plan(items, seed: answer.seed), let mine = maker.model(items, seed: answer.seed, plan: plan) else {
            check("\(items.count) 件：算出了一座城", false)
            continue
        }
        let took = Date.now.timeIntervalSince(start)
        let points = mine.positions.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
        let same = points.count == town.points * 3 && mine.indices.count == town.corners * 4 && mine.parts.count == town.parts && mine.lights.count == town.lights * 8
            && town.sample.enumerated().allSatisfy { abs(Double(points[$0 * town.every]) - $1) < 1e-4 }
            && mine.colors.reduce(0) { $0 + Int($1) } == town.tint
            && zip(plan.spots, town.spots).allSatisfy { abs($0.x - $1[0]) < 1e-9 && abs($0.y - $1[1]) < 1e-9 && abs($0.size - $1[2]) < 1e-9 }
        check("\(items.count) 件：和网页是同一座城（\(town.points) 个点，\(String(format: "%.2f", took)) 秒）", same)

        let grass = stride(from: 0, to: mine.shore.tints.count, by: 7).map { mine.shore.tints[$0] }
        check("\(items.count) 件：草色和网页一样", grass.count == town.grass.count && zip(grass, town.grass).allSatisfy { abs($0 - $1) < 1e-5 })
        check("\(items.count) 件：\(town.areas.count) 片地的名字、位置和件数和网页一样", plan.areas.count == town.areas.count && zip(plan.areas, town.areas).allSatisfy {
            $0.land == $1.land && $0.name == $1.name && $0.color == $1.color && $0.items == $1.items && abs($0.x - $1.x) < 1e-9 && abs($0.y - $1.y) < 1e-9 && abs($0.r - $1.r) < 1e-9
        } && zip([plan.bounds.x, plan.bounds.y, plan.bounds.r], town.bounds).allSatisfy { abs($0 - $1) < 1e-9 })

        func gap(_ range: ClosedRange<Float>) -> Float {
            var most: Float = 0
            for (ours, theirs) in zip(mine.shore.inside, town.shore) where range.contains(theirs) { most = max(most, abs(ours - theirs)) }
            return most
        }
        check("\(items.count) 件：反推出的沙滩和浪花那一圈和网页一样", gap(-1.4 ... 0.33) < 0.001)
        // 再往外只用来把海淡进天色，差一点看不出来
        check("\(items.count) 件：远海淡出的边大致对得上（最多差 \(String(format: "%.2f", gap(-3.2 ... 0.6))) 格）", gap(-3.2 ... 0.6) < 1)
        if items.isEmpty { continue }

        var camera = Camera()
        let size = CGSize(width: 402, height: 874)
        camera.now = Camera.home(plan, in: size)
        camera.look(in: size)
        let seen = plan.spots.map { camera.project(SIMD3($0.x, $0.y, 0)).at }
        check("\(items.count) 件：每块地都在画面里，不压标题和光球", seen.allSatisfy { $0.x > 0 && $0.x < 402 && $0.y > 130 && $0.y < 690 })
        camera.goal = camera.now
        let home = camera.now
        let walked = plan.areas.allSatisfy { area in
            var there = camera
            there.goal = there.inside(area, home: home)
            there.now = there.goal
            there.look(in: size)
            return there.strayed(from: home, plan.radius) && area.items.allSatisfy {
                let at = there.project(SIMD3(plan.spots[$0].x, plan.spots[$0].y, 0)).at
                return at.x > 0 && at.x < 402 && at.y > 130 && at.y < 690
            }
        }
        check("\(items.count) 件：走进每片地，它的事都在画面里；停在全景时不算走近", walked && !camera.strayed(from: home, plan.radius))
        camera.now.dist = 9
        let hits = zip(items, plan.spots).filter { item, plot in
            camera.now.x = plot.x
            camera.now.y = plot.y
            camera.now.pitch = 1.3
            camera.look(in: size)
            let at = camera.project(SIMD3(plot.x, plot.y, 0.05)).at
            return mine.hit(from: camera.lens.eye, along: camera.ray(at)) == item.id
        }
        check("\(items.count) 件：对着哪块地点，就是哪件事（\(hits.count) 中）", hits.count == items.count)
    }

    check("天色和网页一致", answer.skies.enumerated().allSatisfy {
        let sky = Sky.at(Double($0) / 2)
        return abs(sky.night - $1[0]) < 1e-9 && abs(sky.warm - $1[1]) < 1e-9 && abs(sky.turn - $1[2]) < 1e-9
    })
    check("弹法和网页一致", answer.springs.enumerated().allSatisfy { abs(Rise.spring(Double($0) * 0.05) - $1) < 1e-9 })
}
