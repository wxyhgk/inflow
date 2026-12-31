import { badge, between, blend, box, fill, halo, inside, line, moved, pick, polygon, solid, stroke } from "../pen.js";

const PROFILES = {
  round: (v) => Math.sin(Math.PI * (0.1 + v * 0.8)) ** 0.7,
  drum: (v) => 0.78 + 0.22 * Math.sin(Math.PI * v),
  gourd: (v) => 0.62 + 0.38 * Math.cos((v - 0.68) * Math.PI * 1.9),
  drop: (v) => Math.sin(Math.PI * (0.08 + v ** 1.5 * 0.8)) ** 0.8,
};

export default {
  plan: (dice) => ({ profile: pick(dice, Object.keys(PROFILES)), wide: between(dice, 50, 68), tall: between(dice, 88, 112), ribs: Math.floor(between(dice, 3, 7)), strands: Math.floor(between(dice, 4, 9)) }),
  draw(g, p, t, [one, two]) {
    const w = (v) => PROFILES[p.profile](v) * p.wide;
    const at = (v) => -78 + v * p.tall;
    const steps = Array.from({ length: 25 }, (_, i) => i / 24);
    const body = polygon([...steps.map((v) => [w(v), at(v)]), ...steps.toReversed().map((v) => [-w(v), at(v)])]);
    const swing = Math.sin(t * 1.5 * p.tempo) * 0.09;
    const [a, b, c] = p.colors;
    moved(g, { y: -112, turn: swing }, () => {
      moved(g, { y: 112 }, () => {
        const low = at(1);
        halo(g, a, 0, at(0.5), 88, 0.4 + 0.1 * Math.sin(t * 2.2));
        stroke(g, line([[0, -112], [0, -84]]), p.ink, 3);
        solid(g, p, body, a, { pattern: true });
        inside(g, body, () => {
          halo(g, blend(b, p.light, 0.6), 0, at(0.55), p.wide * 1.1, 0.5 + 0.16 * Math.sin(t * 2.2));
          for (let i = 1; i <= p.ribs; i++) {
            const k = (i / (p.ribs + 1)) * 2 - 1;
            stroke(g, line(steps.map((v) => [w(v) * k, at(v)])), blend(a, p.ink, 0.3), 1.6, 0.6);
          }
        });
        solid(g, p, box(-w(0) * 0.9 - 4, -88, w(0) * 1.8 + 8, 13, 5), c);
        solid(g, p, box(-w(1) * 0.9 - 4, low - 3, w(1) * 1.8 + 8, 13, 5), c);
        badge(g, p, one, 0, at(0.5), Math.min(34, p.wide * 0.56));
        moved(g, { y: low + 8, turn: -swing * 1.6 }, () => {
          stroke(g, line([[0, 0], [0, 16]]), c, 3);
          for (let i = 0; i < p.strands; i++) {
            const k = (i / (p.strands - 1)) * 2 - 1;
            stroke(g, line([[k * 7, 30], [k * 13 + Math.sin(t * 2 + i) * 2, 64]]), i % 2 ? b : c, 3);
          }
          badge(g, p, two, 0, 26, 14);
          fill(g, box(-10, 40, 20, 5, 2), c);
        });
      });
    });
  },
};
