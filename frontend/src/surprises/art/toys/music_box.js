import { badge, between, blend, box, circle, fill, halo, line, moved, oval, pick, polygon, shadow, solid, stroke } from "../pen.js";

function note(g, x, y, color, alpha, turn, twin) {
  moved(g, { x, y, turn }, () => {
    fill(g, oval(0, 0, 6, 4.6), color, alpha);
    stroke(g, line([[5, -1], [5, -20]]), color, 2.4, alpha);
    if (twin) {
      fill(g, oval(15, -3, 6, 4.6), color, alpha);
      stroke(g, line([[5, -20], [20, -23], [20, -4]]), color, 2.4, alpha);
    } else stroke(g, line([[5, -20], [13, -14]]), color, 2.4, alpha);
  });
}

export default {
  plan: (dice) => ({
    wide: between(dice, 58, 74), tall: between(dice, 48, 62), corner: between(dice, 4, 16), lid: pick(dice, ["flat", "arch", "peak"]),
    notes: Array.from({ length: 5 }, () => ({ x: between(dice, -62, 62), wait: dice(), turn: between(dice, -0.3, 0.3), twin: dice() > 0.5 })),
  }),
  draw(g, p, t, [one, two]) {
    const [a, b, c] = p.colors;
    const { wide: w, tall: h } = p;
    const top = 92 - h;
    shadow(g, p, 96, w * 1.15);
    // 掀开的盖子
    const back = top - 62;
    const lid = {
      flat: box(-w, back, w * 2, 64, p.corner),
      arch: (q) => { q.moveTo(-w, top); q.lineTo(-w, back + 24); q.quadraticCurveTo(0, back - 26, w, back + 24); q.lineTo(w, top); q.closePath(); },
      peak: polygon([[-w, top], [-w, back + 18], [0, back - 12], [w, back + 18], [w, top]]),
    }[p.lid];
    solid(g, p, lid, blend(a, p.ink, 0.28), { shade: 0.1 });
    moved(g, { y: top * 0.12, sx: 0.86, sy: 0.88 }, () => fill(g, lid, blend(b, p.light, 0.35)));
    // 转着的小圆牌
    halo(g, p.light, 0, top - 36, 52, 0.7);
    stroke(g, line([[0, top + 6], [0, top - 14]]), c, 4);
    const face = Math.cos(t * 1.3 * p.tempo);
    const bob = Math.sin(t * 2.6 * p.tempo) * 2;
    moved(g, { y: top - 40 + bob, sx: Math.max(0.08, Math.abs(face)), sy: 1 }, () => badge(g, p, one, 0, 0, 29));
    // 盒身
    const body = box(-w, top, w * 2, h, p.corner);
    solid(g, p, body, a, { pattern: true });
    fill(g, box(-w - 4, top - 4, w * 2 + 8, 11, 5), c);
    badge(g, p, two, 0, top + h * 0.56, Math.min(20, h * 0.32));
    // 发条
    moved(g, { x: w + 6, y: top + h * 0.52 }, () => {
      stroke(g, line([[-6, 0], [6, 0]]), blend(c, p.ink, 0.3), 5);
      const wing = 5 + 7 * Math.abs(Math.sin(t * 1.3 * p.tempo));
      fill(g, oval(12, -wing, 5, wing * 0.8), c);
      fill(g, oval(12, wing, 5, wing * 0.8), c);
      fill(g, circle(12, 0, 3.5), blend(c, p.ink, 0.3));
    });
    p.notes.forEach(({ x, wait, turn, twin }, i) => {
      const k = (t * 0.22 * p.tempo + wait) % 1;
      note(g, x + Math.sin(k * 7 + i) * 7, top - 18 - k * 78, [a, b, c][i % 3], Math.sin(k * Math.PI), turn, twin);
    });
  },
};
