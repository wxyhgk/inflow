import MetalKit

/// 用 Metal 画一座城。只认三角形、地面和灯，不知道什么是清单、什么是动画。
final class Painter: NSObject {
    /// 放进显存的一座城
    final class City {
        let model: TownModel
        fileprivate let positions, normals, colors, indices, shore, tints: MTLBuffer
        fileprivate let lamps: MTLBuffer?
        fileprivate let lampCount: Int

        fileprivate init?(_ model: TownModel, _ device: MTLDevice) {
            func load(_ data: Data) -> MTLBuffer? { data.withUnsafeBytes { $0.isEmpty ? nil : device.makeBuffer(bytes: $0.baseAddress!, length: $0.count) } }
            guard let positions = load(model.positions), let normals = load(model.normals), let colors = load(model.colors), let indices = load(model.indices),
                  let shore = device.makeBuffer(bytes: model.shore.inside, length: model.shore.inside.count * 4),
                  let tints = device.makeBuffer(bytes: model.shore.tints, length: model.shore.tints.count * 4) else { return nil }
            self.model = model
            (self.positions, self.normals, self.colors, self.indices, self.shore, self.tints) = (positions, normals, colors, indices, shore, tints)
            lampCount = model.lights.count / 8
            lamps = lampCount == 0 ? nil : device.makeBuffer(bytes: model.lights, length: model.lights.count * 4)
        }
    }

    /// 要画的一段；stretch 是横向、纵向各拉多少
    struct Piece {
        var city: City
        var first: Int
        var count: Int
        var base = SIMD3<Float>()
        var axis = SIMD3<Float>(0, 0, 1)
        var stretch = SIMD2<Float>(1, 1)
        var lift: Float = 1
        var reach: Float = .infinity
    }

    struct Scene {
        var city: City
        var pieces: [Piece]
        var grown = 1.0 // 地面从旧的样子变过来几成
        var lamps: City // 点哪座城的灯：楼还没站稳时，新灯先不亮
        var glow = 1.0
        var sky: Sky
        var lens: Camera.Lens
        var time = 0.0
        var changed = true // 影子要不要重画
    }

    // 和 Town.metal 里的一一对应
    private struct World {
        var view, toSun: simd_float4x4
        var sun, eye, right, up: SIMD4<Float>
        var night, warm, time, sea: Float
        var level, texel, grown, span: Float
        var size: SIMD2<Float>
        var glow: Float
        var spare: Float = 0
    }

    private struct Stretch {
        var base, axis: SIMD4<Float>
        var stretch: SIMD2<Float>
        var lift, reach: Float
    }

    private static let shadowSide = 2048
    private static let samples = 4

    let device: MTLDevice
    var scene: Scene?
    private let queue: MTLCommandQueue
    private let thing, caster, ground, water, glow, sky: MTLRenderPipelineState
    private let solid, seen, always: MTLDepthStencilState
    private let shadow: MTLTexture
    private let grid, paint: MTLBuffer
    private var old: (inside: MTLBuffer, tints: MTLBuffer)? // 变之前的地面
    private var cast = matrix_identity_float4x4
    private(set) var frames = 0

    init?(style: URL?) {
        guard let style, let paint = try? JSONDecoder().decode([Float].self, from: Data(contentsOf: style)),
              let device = MTLCreateSystemDefaultDevice(), let queue = device.makeCommandQueue(), let library = device.makeDefaultLibrary() else { return nil }
        func pipeline(_ vertex: String, _ fragment: String?, blend: MTLBlendFactor? = nil) -> MTLRenderPipelineState? {
            let plan = MTLRenderPipelineDescriptor()
            plan.vertexFunction = library.makeFunction(name: vertex)
            plan.depthAttachmentPixelFormat = .depth32Float
            if let fragment {
                plan.fragmentFunction = library.makeFunction(name: fragment)
                plan.rasterSampleCount = Self.samples
                let color = plan.colorAttachments[0]!
                color.pixelFormat = .bgra8Unorm
                if let blend {
                    color.isBlendingEnabled = true
                    (color.sourceRGBBlendFactor, color.sourceAlphaBlendFactor) = (.one, .one)
                    (color.destinationRGBBlendFactor, color.destinationAlphaBlendFactor) = (blend, blend)
                }
            }
            return try? device.makeRenderPipelineState(descriptor: plan)
        }
        func depth(_ compare: MTLCompareFunction, write: Bool) -> MTLDepthStencilState? {
            let plan = MTLDepthStencilDescriptor()
            plan.depthCompareFunction = compare
            plan.isDepthWriteEnabled = write
            return device.makeDepthStencilState(descriptor: plan)
        }
        let n = Shore.side
        var cells: [UInt32] = []
        cells.reserveCapacity((n - 1) * (n - 1) * 6)
        for j in 0 ..< n - 1 {
            for i in 0 ..< n - 1 {
                let a = UInt32(j * n + i), down = UInt32(n)
                cells += [a, a + 1, a + down + 1, a, a + down + 1, a + down]
            }
        }
        let map = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .depth32Float, width: Self.shadowSide, height: Self.shadowSide, mipmapped: false)
        map.usage = [.renderTarget, .shaderRead]
        map.storageMode = .private
        guard let thing = pipeline("thingVertex", "thingFragment"), let caster = pipeline("shadowVertex", nil),
              let ground = pipeline("groundVertex", "groundFragment"), let water = pipeline("groundVertex", "waterFragment", blend: .oneMinusSourceAlpha),
              let glow = pipeline("glowVertex", "glowFragment", blend: .one), let sky = pipeline("skyVertex", "skyFragment"),
              let solid = depth(.less, write: true), let seen = depth(.less, write: false), let always = depth(.always, write: false),
              let shadow = device.makeTexture(descriptor: map), let grid = device.makeBuffer(bytes: cells, length: cells.count * 4),
              let colors = device.makeBuffer(bytes: paint, length: paint.count * 4) else { return nil }
        (self.device, self.queue, self.shadow, self.grid, self.paint) = (device, queue, shadow, grid, colors)
        (self.thing, self.caster, self.ground, self.water, self.glow, self.sky) = (thing, caster, ground, water, glow, sky)
        (self.solid, self.seen, self.always) = (solid, seen, always)
    }

    /// 可以在后台调用
    func load(_ model: TownModel) -> City? { City(model, device) }

    /// 地面从哪里开始变；nil 是不变
    func start(from shore: Shore?) {
        old = shore.flatMap { shore in
            guard let inside = device.makeBuffer(bytes: shore.inside, length: shore.inside.count * 4), let tints = device.makeBuffer(bytes: shore.tints, length: shore.tints.count * 4) else { return nil }
            return (inside, tints)
        }
    }

    @MainActor
    func setUp(_ view: MTKView) {
        view.device = device
        view.colorPixelFormat = .bgra8Unorm
        view.depthStencilPixelFormat = .depth32Float
        view.sampleCount = Self.samples
        view.isPaused = true
        view.enableSetNeedsDisplay = true // 说要画才画
        view.delegate = self
    }

    // MARK: 一帧

    fileprivate func paint(_ view: MTKView) {
        guard let scene, let commands = queue.makeCommandBuffer() else { return }
        frames += 1
        let city = scene.city
        let reach = Float(city.model.plan.radius + 2.6)
        if scene.changed { cast = Self.castFrom(scene.sky.sun, reach) }
        var world = World(view: scene.lens.view, toSun: cast,
                          sun: SIMD4(scene.sky.sun, 0), eye: SIMD4(scene.lens.eye, 0), right: SIMD4(scene.lens.right, 0), up: SIMD4(scene.lens.up, 0),
                          night: Float(scene.sky.night), warm: Float(scene.sky.warm), time: Float(scene.time), sea: 4.4,
                          level: -9, texel: 1 / Float(Self.shadowSide), grown: old == nil ? 1 : Float(scene.grown), span: city.model.shore.span,
                          size: SIMD2(Float(view.drawableSize.width), Float(view.drawableSize.height)), glow: Float(scene.glow))

        func pieces(_ pen: MTLRenderCommandEncoder) {
            var now: City?
            for piece in scene.pieces where piece.count > 0 && piece.stretch.y > 0 {
                if now !== piece.city {
                    now = piece.city
                    for (index, buffer) in [piece.city.positions, piece.city.normals, piece.city.colors].enumerated() { pen.setVertexBuffer(buffer, offset: 0, index: index) }
                }
                var stretch = Stretch(base: SIMD4(piece.base, 0), axis: SIMD4(piece.axis, 0), stretch: piece.stretch, lift: piece.lift, reach: piece.reach)
                pen.setVertexBytes(&stretch, length: MemoryLayout<Stretch>.stride, index: 4)
                pen.drawIndexedPrimitives(type: .triangle, indexCount: piece.count, indexType: .uint32, indexBuffer: piece.city.indices, indexBufferOffset: piece.first * 4)
            }
        }

        if scene.changed {
            let pass = MTLRenderPassDescriptor()
            pass.depthAttachment.texture = shadow
            pass.depthAttachment.loadAction = .clear
            pass.depthAttachment.storeAction = .store
            pass.depthAttachment.clearDepth = 1
            guard let pen = commands.makeRenderCommandEncoder(descriptor: pass) else { return }
            pen.setRenderPipelineState(caster)
            pen.setDepthStencilState(solid)
            pen.setVertexBytes(&world, length: MemoryLayout<World>.stride, index: 3)
            pieces(pen)
            pen.endEncoding()
            self.scene?.changed = false
        }

        guard let pass = view.currentRenderPassDescriptor, let pen = commands.makeRenderCommandEncoder(descriptor: pass) else { return commands.commit() }
        func share() {
            pen.setVertexBytes(&world, length: MemoryLayout<World>.stride, index: 3)
            pen.setFragmentBytes(&world, length: MemoryLayout<World>.stride, index: 3)
        }
        share()
        pen.setFragmentBuffer(paint, offset: 0, index: 5)
        pen.setFragmentTexture(shadow, index: 0)

        pen.setRenderPipelineState(sky)
        pen.setDepthStencilState(always)
        pen.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)

        pen.setRenderPipelineState(thing)
        pen.setDepthStencilState(solid)
        pieces(pen)

        func floor() {
            for (index, buffer) in [0: old?.inside ?? city.shore, 1: city.shore, 5: old?.tints ?? city.tints, 6: city.tints] { pen.setVertexBuffer(buffer, offset: 0, index: index) }
            pen.drawIndexedPrimitives(type: .triangle, indexCount: grid.length / 4, indexType: .uint32, indexBuffer: grid, indexBufferOffset: 0)
        }
        pen.setRenderPipelineState(ground)
        floor()
        world.level = Float(city.model.plan.water)
        share()
        pen.setRenderPipelineState(water)
        floor()

        if scene.sky.night > 0.01, let lamps = scene.lamps.lamps {
            pen.setRenderPipelineState(glow)
            pen.setDepthStencilState(seen)
            pen.setVertexBuffer(lamps, offset: 0, index: 0)
            var count = UInt32(scene.lamps.lampCount)
            pen.setVertexBytes(&count, length: 4, index: 4)
            pen.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4, instanceCount: scene.lamps.lampCount * 2)
        }
        pen.endEncoding()
        if let drawable = view.currentDrawable { commands.present(drawable) }
        commands.commit()
    }

    /// 太阳看出去的正交投影，罩住半径 reach 的一片
    private static func castFrom(_ sun: SIMD3<Float>, _ reach: Float) -> simd_float4x4 {
        let side = abs(sun.z) > 0.98 ? SIMD3<Float>(1, 0, 0) : simd_normalize(SIMD3(-sun.y, sun.x, 0))
        let up = simd_cross(sun, side)
        let deep = -sun / (2 * (reach + 3))
        return simd_float4x4(rows: [SIMD4(side / reach, 0), SIMD4(up / reach, 0), SIMD4(deep, 0.5), SIMD4(0, 0, 0, 1)])
    }
}

extension Painter: MTKViewDelegate {
    func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {}
    func draw(in view: MTKView) { paint(view) }
}
