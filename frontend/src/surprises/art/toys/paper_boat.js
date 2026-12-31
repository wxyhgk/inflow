import { badge, between, blend, circle, fill, halo, inside, line, moved, pick, polygon, solid, stroke } from "../pen.js";

export default {
  plan: (dice) => ({
    mast: between(dice, 76, 96), hull: between(dice, 74, 90), flag: pick(dice, ["pennant", "swallow", "square"]),
    birds: Array.from({ length: 2 + Math.floor(dice() * 3) }, () => ({ x: between(dice, -90, 90), y: between(dice, -100, -62), s: between(dice, 5, 9) })),
  }),
  draw(g, p, t, [one, two]) {
    const [a, b, c] = p.colors;
    const wave = (x, k) => Math.sin(x * 0.045 + t * 1.4 * p.tempo + k * 1.8) * 5;
    const sea = (y, k) => (q) => {
      q.moveTo(-108, 100);
      for (let x = -108; x <= 108; x += 6) q.lineTo(x, y + wave(x, k));
      q.lineTo(108, 100);
      q.closePath();
    };
    halo(g, blend(p.warm, p.light, 0.4), 68, -70, 50, 0.6);
    fill(g, circle(68, -70, 15), p.warm);
    p.birds.forEach(({ x, y, s }, i) => {
      const flap = Math.sin(t * 5 + i * 2) * s * 0.4;
      stroke(g, (q) => { q.moveTo(x - s, y - flap); q.quadraticCurveTo(x - s * 0.4, y - s * 0.5, x, y); q.quadraticCurveTo(x + s * 0.4, y - s * 0.5, x + s, y - flap); }, p.ink, 2, 0.6);
    });
    inside(g, (q) => q.ellipse(0, 40, 108, 58, 0, 0, Math.PI * 2), () => fill(g, sea(48, 0), blend(b, p.ink, 0.12)));
    moved(g, { y: wave(0, 0.5), turn: Math.sin(t * 1.4 * p.tempo + 0.6) * 0.07 }, () => {
      const { hull: w, mast: m } = p;
      // 折纸的两面，一明一暗
      stroke(g, line([[0, 20], [0, 26 - m - 18]]), p.ink, 3);
      const wag = Math.sin(t * 4) * 3;
      const y = 8 - m;
      const flag = { pennant: [[0, y], [30, y + 9 + wag], [0, y + 18]], swallow: [[0, y], [32, y + wag], [23, y + 9 + wag], [32, y + 18 + wag], [0, y + 18]], square: [[0, y], [27, y + wag], [27, y + 17 + wag], [0, y + 17]] }[p.flag];
      fill(g, polygon(flag), c);
      solid(g, p, polygon([[0, 26 - m], [w * 0.62, 24], [-w * 0.62, 24]]), blend(a, p.light, 0.72), { shade: 0.12 });
      fill(g, polygon([[0, 26 - m], [w * 0.62, 24], [0, 24]]), a, 0.14);
      badge(g, p, one, 0, -8, 22);
      const body = polygon([[-w, 14], [-w * 0.3, 24], [w * 0.3, 24], [w, 14], [w * 0.58, 64], [-w * 0.58, 64]]);
      solid(g, p, body, a, { pattern: true });
      stroke(g, line([[-w, 14], [-w * 0.3, 24], [w * 0.3, 24], [w, 14]]), blend(a, p.light, 0.6), 3);
      badge(g, p, two, 0, 43, 14);
    });
    inside(g, (q) => q.ellipse(0, 40, 108, 58, 0, 0, Math.PI * 2), () => {
      fill(g, sea(62, 1), b, 0.92);
      fill(g, sea(78, 2), blend(b, p.light, 0.3), 0.92);
    });
  },
};
