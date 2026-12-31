import { badge, between, blend, box, circle, fill, line, moved, pick, polygon, shadow, solid, stroke, TAU } from "../pen.js";

export default {
  plan: (dice) => ({ body: pick(dice, ["cabin", "round", "arch", "tower"]), ears: pick(dice, ["bells", "cat", "leaf"]), hour: between(dice, 0, 12), ticks: pick(dice, [4, 12]) }),
  draw(g, p, t, [one, two]) {
    const [a, b, c] = p.colors;
    shadow(g, p, 98, 62);
    // 头上的一对
    for (const s of [-1, 1]) {
      const ring = Math.sin(t * 9) * 0.05 * Math.max(0, Math.sin(t * 0.8 * p.tempo));
      moved(g, { x: s * 34, y: -76, turn: s * 0.5 + ring }, () => {
        if (p.ears === "bells") {
          solid(g, p, (q) => { q.arc(0, 0, 19, Math.PI, 0); q.closePath(); }, c);
          fill(g, circle(0, -20, 4), blend(c, p.ink, 0.3));
        } else if (p.ears === "cat") solid(g, p, polygon([[-17, 6], [0, -28], [17, 6]]), a);
        else solid(g, p, (q) => { q.moveTo(0, 6); q.quadraticCurveTo(-20, -14, 0, -32); q.quadraticCurveTo(20, -14, 0, 6); }, p.green);
      });
    }
    const body = {
      cabin: polygon([[-60, -40], [0, -92], [60, -40], [60, 94], [-60, 94]]),
      round: (q) => { q.arc(0, -20, 66, 0, TAU); q.roundRect(-38, 20, 76, 74, 14); },
      arch: (q) => { q.moveTo(-62, 94); q.lineTo(-62, -24); q.arc(0, -24, 62, Math.PI, 0); q.lineTo(62, 94); q.closePath(); },
      tower: box(-56, -84, 112, 178, 22),
    }[p.body];
    solid(g, p, body, a, { pattern: true });
    // 钟摆：一件事在下面晃
    const hole = box(-31, 34, 62, 54, 12);
    fill(g, hole, blend(a, p.ink, 0.55));
    moved(g, { y: 26, turn: Math.sin(t * 2.4 * p.tempo) * 0.3 }, () => {
      stroke(g, line([[0, 0], [0, 32]]), c, 3.5);
      badge(g, p, two, 0, 40, 13.5);
    });
    fill(g, circle(0, -20, 52), b);
    fill(g, circle(0, -20, 45), p.light);
    for (let i = 0; i < p.ticks; i++) {
      const at = (i / p.ticks) * TAU;
      fill(g, circle(Math.sin(at) * 39, -20 - Math.cos(at) * 39, i % 3 ? 1.8 : 3), p.ink, 0.75);
    }
    badge(g, p, one, 0, -20, 24);
    const minute = t * 0.5 * p.tempo + p.hour;
    const hand = (turn, long, width) => moved(g, { y: -20, turn }, () => {
      stroke(g, line([[0, 6], [0, -long]]), p.light, width + 3);
      stroke(g, line([[0, 6], [0, -long]]), p.ink, width);
    });
    hand(minute / 12 + p.hour, 23, 5);
    hand(minute, 36, 3.5);
    fill(g, circle(0, -20, 5), c);
  },
};
