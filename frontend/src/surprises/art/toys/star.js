import { badge, between, blend, circle, fill, halo, moved, oval, polygon, solid, stroke, TAU } from "../pen.js";

// 圆角的星：每个尖用一段曲线带过去
const rounded = (n, outer, inner) => (g) => {
  const at = (i, r) => [Math.sin((i / (n * 2)) * TAU) * r, -Math.cos((i / (n * 2)) * TAU) * r];
  for (let i = 0; i < n; i++) {
    const from = at(i * 2 - 1, inner);
    const tip = at(i * 2, outer * 1.14);
    const to = at(i * 2 + 1, inner);
    const near = (p) => p.map((v, k) => v + (tip[k] - v) * 0.72);
    if (!i) g.moveTo(...from);
    g.lineTo(...near(from));
    g.quadraticCurveTo(...tip, ...near(to));
    g.lineTo(...to);
  }
  g.closePath();
};

export default {
  plan: (dice) => ({
    points: 5 + Math.floor(dice() * 4), inner: between(dice, 44, 54), tilt: between(dice, -0.35, 0.35), blush: dice() > 0.4,
    dust: Array.from({ length: 12 }, () => ({ at: between(dice, 0, TAU), r: between(dice, 80, 106), s: between(dice, 3, 7), wait: between(dice, 0, 6), k: Math.floor(dice() * 3) })),
  }),
  draw(g, p, t, [one, two]) {
    const [a, b, c] = p.colors;
    const beat = 1 + Math.sin(t * 2 * p.tempo) * 0.03;
    const ring = (from, to) => (q) => q.ellipse(0, 0, 100, 27, 0, from, to);
    const angle = t * 0.8 * p.tempo;
    const moon = [Math.cos(angle) * 100, Math.sin(angle) * 27];
    const orbit = (draw) => moved(g, { turn: p.tilt }, draw);
    halo(g, a, 0, 0, 112, 0.4);
    p.dust.forEach(({ at, r, s, wait, k }) => {
      const on = 0.5 + 0.5 * Math.sin(t * 1.8 + wait);
      const [x, y, d] = [Math.cos(at) * r, Math.sin(at) * r, s * (0.6 + on * 0.5)];
      fill(g, polygon([[x, y - d], [x + d * 0.28, y - d * 0.28], [x + d, y], [x + d * 0.28, y + d * 0.28], [x, y + d], [x - d * 0.28, y + d * 0.28], [x - d, y], [x - d * 0.28, y - d * 0.28]]), [a, b, c][k], 0.4 + on * 0.6);
    });
    orbit(() => {
      stroke(g, ring(Math.PI, TAU), blend(c, p.light, 0.2), 5);
      if (moon[1] < 0) badge(g, p, two, ...moon, 14);
    });
    moved(g, { sx: beat, turn: Math.sin(t * 0.9 * p.tempo) * 0.08 }, () => {
      const trace = rounded(p.points, 78, p.inner);
      stroke(g, trace, blend(a, p.light, 0.5), 7);
      solid(g, p, trace, a, { pattern: true });
      if (p.blush) for (const x of [-42, 42]) fill(g, oval(x, 16, 7, 4.5), b, 0.9);
      badge(g, p, one, 0, 0, 30);
    });
    orbit(() => {
      stroke(g, ring(0, Math.PI), c, 5);
      if (moon[1] >= 0) badge(g, p, two, ...moon, 17);
    });
    fill(g, circle(-30, -48, 4), p.light, 0.8);
  },
};
