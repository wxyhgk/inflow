import { mix, TAU } from "../draw.js";
import { Dust } from "../algorithms/dust.js";
import { gradient } from "../algorithms/palette.js";
import { rng } from "../algorithms/random.js";

const COUNT = 7000;
const SPAN = 430;
const HUES = 256;

// 替换 orb：按住说话的那团光。平时是一缕慢慢变形的烟（Clifford 吸引子，公开公式），按住时张开、提亮，随声音抖动。
export const breath = {
  id: "breath",
  draw(stage, g, dt) {
    const s = (stage.breath ??= make(stage));
    const { gather, level, time } = stage;
    const { x, y } = stage.orb;
    if (stage.holding && !stage.still && stage.sparks.length < 700) {
      for (let i = 0; i < 9; i++) {
        const angle = s.random() * TAU;
        const far = Math.max(stage.w, stage.h) * (0.25 + s.random() * 0.4);
        stage.sparks.push({ x: x + Math.cos(angle) * far, y: y + Math.sin(angle) * far, vx: 0, vy: 0, life: 0, end: 2.2, home: true });
      }
    }
    const r = 30 + gather * 12 + level * 9;
    const halo = r * (3 + gather * 3 + level);
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = 0.42 + gather * 0.4;
    g.drawImage(stage.glow, x - halo, y - halo, halo * 2, halo * 2);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";

    if (!stage.still || !s.drawn) {
      const slow = stage.still ? 0 : time * 0.16;
      const [a, b, c, d] = [-1.7 + Math.sin(slow) * 0.16, 1.55 + Math.cos(slow * 1.3) * 0.2, -0.9 + Math.sin(slow * 0.7 + 2) * 0.35, -1.15 + Math.cos(slow * 0.9) * 0.3];
      const size = (32 + gather * 26) * (1 + level * 0.16 + Math.sin(time * 1.3) * 0.03);
      const turn = slow * 1.4;
      const [ct, st] = [Math.cos(turn), Math.sin(turn)];
      const shine = mix(0.075, 0.12, gather);
      const { points, tint, dust } = s;
      for (let round = stage.still ? 14 : 1; round > 0; round--)
        for (let i = 0; i < COUNT; i++) {
          const px = points[i * 2];
          const py = points[i * 2 + 1];
          const u = Math.sin(a * py) + c * Math.cos(a * px);
          const v = Math.sin(b * px) + d * Math.cos(b * py);
          points[i * 2] = u;
          points[i * 2 + 1] = v;
          // 颜色跟着位置走：同一片烟是同一种颜色，混在一起才不会发灰
          const hue = (((u + v * 0.7 + 4 + time * 0.12) * HUES * 0.22) % HUES | 0) * 3;
          dust.add(SPAN / 2 + (u * ct - v * st) * size, SPAN / 2 + (u * st + v * ct) * size, tint[hue] * shine, tint[hue + 1] * shine, tint[hue + 2] * shine);
        }
      s.drawn = true;
    }
    s.dust.show(g, stage.still ? 1 : Math.exp(-dt * 8), 1, x - SPAN / 2, y - SPAN / 2);

    // 中间留一颗实心的光，手指知道该按哪里
    const heart = r * 0.62;
    const core = g.createRadialGradient(x, y - heart * 0.2, 0, x, y, heart);
    stage.colors.orb.forEach(([at, color]) => core.addColorStop(at, color));
    g.fillStyle = core;
    g.beginPath();
    g.arc(x, y, heart, 0, TAU);
    g.fill();
  },
};

function make(stage) {
  const random = rng(7);
  const colorAt = gradient(stage);
  const points = new Float32Array(COUNT * 2).map(() => random() * 2 - 1);
  const tint = new Float32Array(HUES * 3);
  for (let i = 0; i < HUES; i++) colorAt(i / HUES).forEach((v, k) => (tint[i * 3 + k] = v / 255));
  return { random, points, tint, dust: new Dust(SPAN, SPAN, 90_000), drawn: false };
}
