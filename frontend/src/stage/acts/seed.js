import { burst, glow, mix, picture, ring, smooth, span } from "../draw.js";

const SECONDS = 1.15;

// 画面缩成一粒光，落到起点。
export const seed = {
  id: "seed",
  seconds: SECONDS,
  draw(stage, g, p, dt, show) {
    const t = p * SECONDS;
    const { focus, root } = stage;
    const shrink = smooth(span(t, 0, 0.5));
    show.veil = Math.min(show.veil, 1 - shrink);
    // 从这一幕开始播时，前面没有显影过，先淡入
    if (shrink < 1) picture(stage, g, show, mix(1, 0.02, shrink), show.seen ?? smooth(span(t, 0, 0.2)));
    if (shrink <= 0.7) return;
    const fall = span(t, 0.5, SECONDS) ** 2;
    const x = mix(focus.x, root.x, fall) + Math.sin(fall * Math.PI) * stage.size * 0.16;
    const y = mix(focus.y, root.y - 4, fall);
    glow(stage, g, x, y, 34);
    glow(stage, g, x, y, 13.6);
    if (Math.random() < 0.8) stage.sparks.push({ x, y, vx: 0, vy: -20, life: 0, end: 0.6 });
  },
  end(stage) {
    const { root, size } = stage;
    ring(stage, root.x, root.y, size * 0.9, 0.16);
    ring(stage, root.x, root.y, size * 0.5, 0.16);
    burst(stage, root.x, root.y - 4, 46, 230);
    stage.pulse(1);
  },
};
