import { badge, between, blend, box, fill, inside, line, moved, pick, polygon, solid, stroke } from "../pen.js";

const SHAPES = {
  diamond: [[0, -62], [48, -10], [0, 56], [-48, -10]],
  hexagon: [[0, -56], [50, -28], [50, 24], [0, 50], [-50, 24], [-50, -28]],
  swallow: [[0, -52], [70, -34], [34, 4], [26, 52], [0, 26], [-26, 52], [-34, 4], [-70, -34]],
  fish: [[0, -58], [46, -30], [40, 10], [14, 34], [32, 58], [-32, 58], [-14, 34], [-40, 10], [-46, -30]],
};

export default {
  plan: (dice) => ({ shape: pick(dice, Object.keys(SHAPES)), bows: Math.floor(between(dice, 4, 8)), lean: between(dice, 0.12, 0.34) * (dice() > 0.5 ? 1 : -1), clouds: Array.from({ length: 3 }, () => [between(dice, -90, 80), between(dice, -90, 80), between(dice, 8, 14)]) }),
  draw(g, p, t, [one, two]) {
    const [a, b, c] = p.colors;
    const beat = t * 1.5 * p.tempo;
    const x = Math.sin(beat * 0.8) * 7;
    const y = -36 + Math.sin(beat) * 5;
    const turn = p.lean + Math.sin(beat * 0.8 + 0.7) * 0.08;
    p.clouds.forEach(([cx, cy, r], i) => {
      const drift = cx + Math.sin(t * 0.25 + i) * 8;
      fill(g, (q) => { q.ellipse(drift, cy, r * 1.9, r * 0.8, 0, 0, 7); q.ellipse(drift - r * 0.4, cy - r * 0.5, r * 0.9, r * 0.8, 0, 0, 7); }, blend(b, p.light, 0.78), 0.75);
    });
    // 尾巴从风筝下端一节一节地飘
    const base = [x - Math.sin(turn) * 52, y + Math.cos(turn) * 52];
    const side = -Math.sign(p.lean);
    const tail = Array.from({ length: 19 }, (_, i) => {
      const k = i / 18;
      return [base[0] + side * k * k * 34 + Math.sin(beat * 1.7 - i * 0.55) * 10 * k, base[1] + k * 74];
    });
    stroke(g, (q) => { q.moveTo(x, y); q.quadraticCurveTo(x - side * 50, 60, -side * 96, 104); }, p.ink, 1.4, 0.45);
    stroke(g, line(tail), blend(a, p.ink, 0.2), 2.5);
    for (let i = 1; i < p.bows; i++) {
      const at = Math.round((i / p.bows) * 17);
      const [px, py] = tail[at];
      const color = [b, c, a][i % 3];
      moved(g, { x: px, y: py, turn: Math.sin(beat * 1.7 - at * 0.55) * 0.5 }, () => {
        fill(g, polygon([[0, 0], [-10, -6], [-10, 6]]), color);
        fill(g, polygon([[0, 0], [10, -6], [10, 6]]), color);
      });
    }
    badge(g, p, two, ...tail.at(-1), 14);
    moved(g, { x, y, turn }, () => {
      const trace = polygon(SHAPES[p.shape]);
      stroke(g, trace, blend(a, p.light, 0.55), 6);
      solid(g, p, trace, a, { pattern: true });
      inside(g, trace, () => {
        fill(g, box(-90, 4, 180, 90, 0), b, 0.85);
        fill(g, box(0, -90, 90, 180, 0), p.ink, 0.08);
      });
      stroke(g, line([[0, -56], [0, 50]]), c, 2.5);
      badge(g, p, one, 0, -6, 25);
    });
  },
};
