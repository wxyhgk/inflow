import MetalKit
import SwiftUI

/// 小镇的画面和手势：一根手指转，两根手指缩放和挪动，点一下打开。
/// 引擎每走一步，这里才画一帧；引擎停了就不再画。
struct TownView: UIViewRepresentable {
    let form: TownForm
    let stage: Stage
    let tapped: (CGPoint) -> Void

    func makeCoordinator() -> Hands { Hands(self) }

    func makeUIView(context: Context) -> MTKView {
        let view = MTKView()
        form.painter.setUp(view)
        form.redraw = { [weak view] in view?.setNeedsDisplay() }
        view.isAccessibilityElement = false
        view.accessibilityElementsHidden = true // 逐件朗读由上层给

        let hands = context.coordinator
        let turn = UIPanGestureRecognizer(target: hands, action: #selector(Hands.turn))
        turn.maximumNumberOfTouches = 1
        let slide = UIPanGestureRecognizer(target: hands, action: #selector(Hands.slide))
        slide.minimumNumberOfTouches = 2
        let zoom = UIPinchGestureRecognizer(target: hands, action: #selector(Hands.zoom))
        let tap = UITapGestureRecognizer(target: hands, action: #selector(Hands.tap))
        for one in [turn, slide, zoom, tap] {
            one.delegate = hands
            view.addGestureRecognizer(one)
        }
        return view
    }

    func updateUIView(_ view: MTKView, context: Context) {
        context.coordinator.town = self
    }

    final class Hands: NSObject, UIGestureRecognizerDelegate {
        var town: TownView

        init(_ town: TownView) { self.town = town }

        // 正在演的时候镜头自己走
        private func moved(_ change: (TownForm) -> Void) {
            guard town.stage.show == nil else { return }
            change(town.form)
            town.stage.wake()
        }

        @objc func turn(_ hand: UIPanGestureRecognizer) {
            let by = hand.translation(in: hand.view)
            hand.setTranslation(.zero, in: hand.view)
            moved { $0.turn(by.x, by.y) }
        }

        @objc func slide(_ hand: UIPanGestureRecognizer) {
            let by = hand.translation(in: hand.view)
            hand.setTranslation(.zero, in: hand.view)
            moved { $0.slide(by.x, by.y) }
        }

        @objc func zoom(_ hand: UIPinchGestureRecognizer) {
            let by = hand.scale
            hand.scale = 1
            moved { $0.zoom(by, at: hand.location(in: hand.view)) }
        }

        @objc func tap(_ hand: UITapGestureRecognizer) { town.tapped(hand.location(in: hand.view)) }

        func gestureRecognizer(_ one: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
            // 缩放和两指挪动可以一起来
            one is UIPinchGestureRecognizer || other is UIPinchGestureRecognizer
        }
    }
}
