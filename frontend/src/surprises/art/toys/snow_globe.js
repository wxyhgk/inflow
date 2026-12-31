import { badge, between, blend, circle, fill, halo, inside, oval, pick, polygon, shadow, solid, stroke } from "../pen.js";

export default {
  plan: (dice) => ({
    base: pick(dice, ["wide", "bell", "drum"]), low: between(dice, 20, 32),
    trees: Array.from({ length: 2 + Math.floor(dice() * 4) }, () => ({ x: between(dice, -58, 58), h: between(dice, 20, 38) })),
    flakes: Array.from({ length: 46 }, () => ({ x: between(dice, -72, 72), y: dice(), r: between(dice, 1.2, 3.2), v: between(dice, 0.05, 0.13), sway: between(dice, 0, 6) })),
  }),
  draw(g, p, t, [one, two]) {
    const [a, b, c] = p.colors;
    const glass = circle(0, -20, 76);
    shadow(g, p, 98, 72);
    halo(g, b, 0, -20, 104, 0.3);
    fill(g, glass, blend(b, p.light, 0.55));
    inside(g, glass, () => {
      halo(g, p.light, -10, -50, 80, 0.8);
      p.trees.forEach(({ x, h }) => {
        for (let k = 0; k < 3; k++) fill(g, polygon([[x - h * (0.42 - k * 0.09), 34 - k * h * 0.28], [x + h * (0.42 - k * 0.09), 34 - k * h * 0.28], [x, 34 - h * 0.55 - k * h * 0.28]]), blend(c, p.ink, 0.12 * (3 - k)));
      });
      badge(g, p, one, 0, -12 + Math.sin(t * 1.1 * p.tempo) * 2, 36);
      fill(g, oval(-14, 52, 78, p.low), p.light);
      fill(g, oval(36, 58, 60, p.low), blend(b, p.light, 0.8));
      p.flakes.forEach(({ x, y, r, v, sway }) => {
        const k = (y + t * v * p.tempo) % 1;
        fill(g, circle(x + Math.sin(t * 0.9 + sway * 3) * sway, -100 + k * 158, r), p.light, 0.95);
      });
    });
    stroke(g, glass, p.light, 3, 0.85);
    stroke(g, (q) => q.arc(0, -20, 65, Math.PI * 1.08, Math.PI * 1.42), p.light, 7, 0.75);
    fill(g, circle(-32, -72, 4), p.light, 0.85);
    const base = {
      wide: polygon([[-54, 48], [54, 48], [68, 96], [-68, 96]]),
      bell: (q) => { q.moveTo(-50, 48); q.quadraticCurveTo(-52, 84, -74, 96); q.lineTo(74, 96); q.quadraticCurveTo(52, 84, 50, 48); q.closePath(); },
      drum: (q) => q.roundRect(-60, 48, 120, 48, 14),
    }[p.base];
    solid(g, p, base, a, { pattern: true });
    fill(g, (q) => q.roundRect(-58, 43, 116, 11, 5), c);
    badge(g, p, two, 0, 76, 15);
  },
};
