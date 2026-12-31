import { blend, box, circle, fill, halo, inside, line, moved, polygon, shadow, solid, TAU } from "./pen.js";

const clamp = (x) => Math.min(1, Math.max(0, x));
export const span = (t, from, to) => clamp((t - from) / (to - from));
// 弹簧：冲过头，再晃回来
export const springy = (t) => (t <= 0 ? 0 : 1 - Math.exp(-5.2 * t) * Math.cos(10.5 * t));

export const OPENING = 2.2; // 拆开一共几秒
const POP = 0.62; // 盖子弹开的那一刻
export const growth = (t) => springy((t - POP - 0.06) / 1.15);

function bow(g, p, y) {
  for (const s of [-1, 1]) {
    solid(g, p, (q) => { q.moveTo(0, y); q.bezierCurveTo(s * 14, y - 34, s * 48, y - 30, s * 40, y - 8); q.bezierCurveTo(s * 34, y + 6, s * 12, y + 4, 0, y); }, p.colors[1]);
    fill(g, polygon([[0, y], [s * 24, y + 20], [s * 12, y + 22]]), blend(p.colors[1], p.ink, 0.15));
  }
  fill(g, circle(0, y, 7.5), blend(p.colors[1], p.light, 0.25));
}

// 包好的盒子。shake 是晃的幅度；since 是拆开了几秒，没拆是 null
export function drawBox(g, p, { t = 0, shake = 0, since = null }) {
  const go = since ?? 0;
  if (go > OPENING) return;
  const press = since === null ? 0 : Math.sin(span(go, 0, POP) * Math.PI) * 0.16 * (0.7 + 0.3 * Math.sin(go * 26));
  const turn = Math.sin(t * 11) * 0.05 * shake + (since === null || go > POP ? 0 : Math.sin(go * 34) * 0.07 * span(go, 0, 0.3));
  const off = span(go, POP, POP + 0.9);
  const fold = springy((go - POP) / 1.1);
  const gone = 1 - span(go, POP + 0.55, POP + 1.05);
  if (go > POP) burst(g, p, go - POP);
  g.save();
  moved(g, { y: 92, turn, sx: 1 + press * 0.7, sy: 1 - press }, () => {
    g.globalAlpha = 1;
    if (gone < 1) moved(g, { sx: 1, sy: Math.max(0.01, gone) }, () => walls(g, p, fold));
    else walls(g, p, fold);
    // 盖子飞走
    if (off >= 1) return;
    moved(g, { x: off * 74, y: -off * 150 + off * off * 90, turn: off * 2.1, sx: 1 - off * off }, () => {
      solid(g, p, box(-66, -110, 132, 28, 7), blend(p.colors[0], p.light, 0.12));
      fill(g, box(-11, -110, 22, 28, 0), p.colors[1]);
      bow(g, p, -112);
    });
  });
  g.restore();
}

function walls(g, p, fold) {
  if (fold <= 0) shadow(g, p, 4, 76);
  // 侧面往两边倒下去
  for (const s of [-1, 1]) if (fold > 0) moved(g, { x: s * 58, turn: s * Math.min(1.5, fold * 1.5) }, () => solid(g, p, box(s > 0 ? 0 : -6, -56, 6, 56, 2), blend(p.colors[0], p.ink, 0.2)));
  moved(g, { sy: fold > 0 ? Math.max(0.04, 1 - fold) : 1, sx: 1 }, () => {
    const front = box(-58, -84, 116, 84, 8);
    solid(g, p, front, p.colors[0], { pattern: true });
    inside(g, front, () => fill(g, box(-11, -84, 22, 84, 0), p.colors[1]));
  });
}

function burst(g, p, t) {
  halo(g, p.warm, 0, 20, 40 + t * 90, Math.max(0, 0.8 - t));
  p.confetti.forEach(({ angle, speed, spin, size, k }) => {
    const life = t / 1.6;
    if (life > 1) return;
    const x = Math.cos(angle) * speed * (1 - Math.exp(-t * 3));
    const y = 20 + Math.sin(angle) * speed * (1 - Math.exp(-t * 3)) + 70 * t * t;
    moved(g, { x, y, turn: spin * t * TAU }, () => {
      g.globalAlpha = 1;
      if (k % 3) fill(g, box(-size, -size * 0.45, size * 2, size * 0.9, 1.5), p.hues[k % p.hues.length], 1 - life ** 3);
      else fill(g, circle(0, 0, size * 0.7), p.hues[k % p.hues.length], 1 - life ** 3);
    });
  });
}
