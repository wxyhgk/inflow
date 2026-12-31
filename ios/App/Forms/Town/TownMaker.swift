import Foundation
import JavaScriptCore

/// 在后台跑 town.core.js，把一串事情变成一座城。和网页用的是同一份代码。
/// 新的一单来了，还没开工的旧单就不做了。
final class TownMaker: @unchecked Sendable {
    private let queue = DispatchQueue(label: "town", qos: .userInitiated)
    private let source: URL
    private var context: JSContext? // 只在 queue 里用
    private var order = 0 // 只在主线程改

    init(source: URL) { self.source = source }

    /// 平面图先到，三角形后到，都在主线程交货
    @MainActor
    func make(_ items: [TownItem], seed: Int, plan: @escaping @MainActor (TownPlan) -> Void, model: @escaping @MainActor (TownModel) -> Void) {
        order += 1
        let mine = order
        let current: @Sendable () -> Bool = { DispatchQueue.main.sync { self.order == mine } }
        queue.async {
            guard current(), let layout = self.plan(items, seed: seed) else { return }
            DispatchQueue.main.async { if self.order == mine { plan(layout) } }
            guard current(), let town = self.model(items, seed: seed, plan: layout) else { return }
            DispatchQueue.main.async { if self.order == mine { model(town) } }
        }
    }

    // MARK: 在后台

    private func core() -> JSContext? {
        if let context { return context }
        guard let code = try? String(contentsOf: source, encoding: .utf8), let next = JSContext() else { return nil }
        next.exceptionHandler = { _, error in print("小镇没算出来：", error?.toString() ?? "") }
        next.evaluateScript(code)
        context = next
        return next
    }

    private func call(_ body: String, _ items: [TownItem], _ seed: Int) -> JSValue? {
        let list = items.map { ["id": $0.id, "key": $0.key, "title": $0.title, "done": $0.done] as [String: Any] }
        let answer = core()?.evaluateScript("(items, seed) => \(body)")?.call(withArguments: [list, seed])
        return answer?.isUndefined == false ? answer : nil
    }

    func plan(_ items: [TownItem], seed: Int) -> TownPlan? {
        let short = """
        {
            const { radius, water, spots, routes, areas } = LifeTown.plan('island', items, seed);
            const { bounds } = LifeTown.MAPS.island.layout(items.length, items, seed);
            return JSON.stringify({ radius, water, spots, routes, areas, bounds });
        }
        """
        guard let text = call(short, items, seed)?.toString() else { return nil }
        return try? JSONDecoder().decode(TownPlan.self, from: Data(text.utf8))
    }

    func model(_ items: [TownItem], seed: Int, plan: TownPlan) -> TownModel? {
        guard let made = call("LifeTown.model('island', items, seed)", items, seed), let ground = made.forProperty("ground"),
              let rest = made.context.evaluateScript("(made) => JSON.stringify(made.parts.map((one) => ({ ...one, base: one.base ?? [0, 0, 0], axis: one.axis ?? [0, 0, 1] })))")?.call(withArguments: [made])?.toString(),
              let parts = try? JSONDecoder().decode([TownModel.Part].self, from: Data(rest.utf8)),
              let lights = made.forProperty("lights")?.toArray() as? [[Double]] else { return nil }
        return TownModel(
            items: items, plan: plan,
            positions: made.bytes("positions"), normals: made.bytes("normals"), colors: made.bytes("colors"), indices: made.bytes("indices"), parts: parts,
            lights: lights.flatMap { light -> [Float] in
                let color = Int(light[4])
                return light[..<4].map(Float.init) + [16, 8, 0].map { Float(color >> $0 & 255) / 255 } + [0]
            },
            shore: Shore(positions: ground.bytes("positions"), tints: ground.bytes("tints"))
        )
    }
}

private extension JSValue {
    /// 整块复制 TypedArray，不逐个转成对象
    func bytes(_ name: String) -> Data {
        guard let array = forProperty(name), let context = context.jsGlobalContextRef,
              let object = JSValueToObject(context, array.jsValueRef, nil),
              let start = JSObjectGetTypedArrayBytesPtr(context, object, nil) else { return Data() }
        return Data(bytes: start, count: JSObjectGetTypedArrayByteLength(context, object, nil))
    }
}
