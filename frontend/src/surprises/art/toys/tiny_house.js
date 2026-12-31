import { badge, between, blend, box, circle, fill, halo, line, moved, oval, pick, polygon, shadow, solid, stroke } from "../pen.js";

export default {
  plan: (dice) => ({
    wide: between(dice, 46, 58), tall: between(dice, 66, 84), roof: pick(dice, ["gable", "barn", "dome", "slope"]), side: dice() > 0.5 ? 1 : -1,
    tree: between(dice, 16, 24), flowers: Array.from({ length: 7 }, () => ({ x: between(dice, -88, 88), k: Math.floor(dice() * 3) })),
  }),
  draw(g, p, t, [one, two]) {
    const [a, b, c] = p.colors;
    const { wide: w, tall: h, side } = p;
    const top = 84 - h;
    const peak = top - 54;
    shadow(g, p, 98, 100);
    solid(g, p, oval(0, 88, 100, 16), blend(p.green, p.light, 0.1));
    // 烟囱和一口一口的烟
    const chimney = side * w * 0.55;
    for (let i = 0; i < 4; i++) {
      const k = (t * 0.2 * p.tempo + i / 4) % 1;
      fill(g, circle(chimney + Math.sin(k * 5) * 7 + k * 12 * side, peak + 6 - k * 46, 4 + k * 9), blend(b, p.light, 0.75), (1 - k) * 0.8);
    }
    solid(g, p, box(chimney - 8, peak + 6, 16, 44, 3), blend(b, p.ink, 0.2));
    // 树
    const tree = -side * (w + 22);
    stroke(g, line([[tree, 86], [tree, 56]]), blend(c, p.ink, 0.5), 5);
    moved(g, { x: tree, y: 82, turn: Math.sin(t * 1.2 * p.tempo) * 0.05 }, () => solid(g, p, circle(0, -38, p.tree), p.green));
    solid(g, p, box(-w, top, w * 2, h, 6), a, { pattern: true });
    const roof = {
      gable: polygon([[-w - 12, top + 6], [0, peak], [w + 12, top + 6]]),
      barn: polygon([[-w - 10, top + 6], [-w * 0.72, top - 30], [0, peak], [w * 0.72, top - 30], [w + 10, top + 6]]),
      dome: (q) => { q.moveTo(-w - 10, top + 6); q.bezierCurveTo(-w, peak - 8, w, peak - 8, w + 10, top + 6); q.closePath(); },
      slope: polygon([[-w - 10, top + 6], [-side * w * 0.5, peak], [w + 10, top + 6]]),
    }[p.roof];
    solid(g, p, roof, b);
    stroke(g, line([[-w - 10, top + 6], [w + 10, top + 6]]), blend(b, p.light, 0.5), 5);
    // 门、亮着灯的窗
    solid(g, p, (q) => { q.moveTo(-13, 86); q.lineTo(-13, 58); q.arc(0, 58, 13, Math.PI, 0); q.lineTo(13, 86); q.closePath(); }, c);
    fill(g, circle(8, 70, 2), p.light);
    for (const x of [-w * 0.68, w * 0.68]) {
      halo(g, p.warm, x, 62, 24, 0.55 + 0.2 * Math.sin(t * 1.7 + x));
      fill(g, box(x - 8, 53, 16, 18, 4), blend(p.warm, p.light, 0.45));
      stroke(g, line([[x, 53], [x, 71]]), a, 2);
    }
    badge(g, p, one, 0, top + 14, 25);
    // 屋檐下晃着的小招牌
    moved(g, { x: side * (w + 19), y: top + 4 }, () => {
      stroke(g, line([[-side * 19, 0], [side * 5, 0]]), p.ink, 3);
      moved(g, { turn: Math.sin(t * 1.9 * p.tempo) * 0.16 }, () => {
        stroke(g, line([[0, 0], [0, 10]]), p.ink, 2);
        badge(g, p, two, 0, 26, 15);
      });
    });
    p.flowers.forEach(({ x, k }) => fill(g, circle(x, 92 - Math.abs(x) * 0.03, 3.4), [b, c, p.light][k]));
  },
};
