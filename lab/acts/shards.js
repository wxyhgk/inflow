import { glow, mix, outBack, ring, smooth, span, TAU } from "../draw.js";
import Delaunator from "../algorithms/delaunator.js";
import { fromWords } from "../algorithms/cloud.js";
import { hexes } from "../algorithms/palette.js";
import { rng, seedOf } from "../algorithms/random.js";

const SECONDS = 3.4;
const LOCK = 2.35; // 最后一片合上的时刻

// 替换 shatter + picture：字裂成一把彩色玻璃，在空中翻飞，一片一片合成一幅画。
export const shards = {
  id: "shards",
  seconds: SECONDS,
  start(stage, show) {
    const random = rng(seedOf(show.item));
    const points = [];
    const rim = 40;
    for (let i = 0; i < rim; i++) points.push(Math.cos((i / rim) * TAU) * 0.5, Math.sin((i / rim) * TAU) * 0.5);
    for (let k = 0; points.length < (rim + 62) * 2 && k < 4000; k++) {
      const [angle, reach] = [random() * TAU, Math.sqrt(random()) * 0.44];
      const [x, y] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
      let clear = true;
      for (let i = 0; i < points.length; i += 2) if (Math.hypot(points[i] - x, points[i + 1] - y) < 0.075) clear = false;
      if (clear) points.push(x, y);
    }
    const { triangles } = new Delaunator(Float64Array.from(points));
    const count = triangles.length / 3;
    const from = fromWords(stage, show, count, random);
    const colors = hexes(stage);
    show.shards = {
      cut: false,
      lit: false,
      pieces: Array.from({ length: count }, (_, i) => {
        const corners = [0, 1, 2].map((k) => ({ x: points[triangles[i * 3 + k] * 2], y: points[triangles[i * 3 + k] * 2 + 1] }));
        const x = (corners[0].x + corners[1].x + corners[2].x) / 3;
        const y = (corners[0].y + corners[1].y + corners[2].y) / 3;
        const out = Math.hypot(x, y) / 0.5;
        return {
          x, y, corners: corners.map((c) => ({ x: c.x - x, y: c.y - y })),
          fromX: from[i * 2], fromY: from[i * 2 + 1],
          color: colors[Math.floor(random() * colors.length)],
          angle: random() * TAU, spin: (random() - 0.5) * 9, flip: random() * TAU, tumble: 4 + random() * 7,
          orbit: random() * TAU, far: 0.62 + random() * 0.75, speed: 1.1 + random() * 1.3,
          late: random() * 0.3, land: LOCK - 0.95 + out * 0.42 + random() * 0.38, // 从中心往外合
        };
      }),
    };
  },
  draw(stage, g, p, dt, show) {
    const s = show.shards;
    const t = p * SECONDS;
    const { focus, picture: size } = stage;
    show.veil = smooth(span(t, 0, 0.45));
    const image = stage.images.get(show.item.key);
    if (image && !s.cut) cut(s, image);
    const whole = smooth(span(t, LOCK - 0.05, LOCK + 0.35));
    show.seen = whole;
    if (whole > 0) glow(stage, g, focus.x, focus.y, size * 1.25, whole * 0.75);
    if (whole < 1) {
      for (const one of s.pieces) {
        const rise = smooth(span(t, one.late, one.late + 0.85));
        const land = span(t, one.land - 0.5, one.land);
        const home = land < 1 ? outBack(land) : 1;
        const angle = one.orbit + t * one.speed;
        const wild = size * one.far;
        const wx = mix(one.fromX, focus.x + Math.cos(angle) * wild * 1.25, rise);
        const wy = mix(one.fromY, focus.y + Math.sin(angle) * wild * 0.8, rise);
        const x = mix(wx, focus.x + one.x * size, home);
        const y = mix(wy, focus.y + one.y * size, home);
        const free = 1 - smooth(land);
        const turn = (one.angle + one.spin * t) * free;
        const face = mix(1, Math.cos(one.flip + one.tumble * t), free); // 侧过身去就变窄，像玻璃在翻
        const scale = mix(0.35, 1, Math.max(rise * 0.75, smooth(land))) * size;
        g.setTransform(new DOMMatrix(g.getTransform()).translateSelf(x, y).rotateSelf((turn * 180) / Math.PI).scaleSelf(scale * face, scale));
        g.beginPath();
        one.corners.forEach((c) => g.lineTo(c.x, c.y));
        g.closePath();
        g.globalAlpha = span(t, one.late, one.late + 0.15) * mix(0.82, 1, land);
        g.fillStyle = one.color;
        g.fill();
        if (one.sprite && land > 0) {
          g.globalAlpha = smooth(span(land, 0.1, 0.7));
          g.drawImage(one.sprite, one.box.x, one.box.y, one.box.w, one.box.h);
        }
        // 正对着光的一瞬间闪一下；刚合上时沿着裂缝亮一下
        const flash = Math.max(free * Math.max(0, Math.abs(face) - 0.93) * 9, land >= 1 ? 0.4 * (1 - span(t, one.land, one.land + 0.22)) : 0);
        if (flash > 0.02) {
          g.globalAlpha = Math.min(0.6, flash);
          g.fillStyle = "#FFFFFF";
          g.fill();
        }
        resetTo(stage, g);
      }
    }
    if (whole > 0 && image) {
      g.globalAlpha = whole;
      const wide = size * 1.09;
      g.drawImage(image, focus.x - wide / 2, focus.y - wide / 2, wide, wide);
    }
    g.globalAlpha = 1;
    if (t > LOCK && !s.lit) {
      s.lit = true;
      ring(stage, focus.x, focus.y, size * 1.3);
      stage.pulse(0.8);
    }
  },
  end(stage, show) {
    show.seen = 1;
    show.shards = null;
  },
};

function resetTo(stage, g) {
  const dpr = g.canvas.width / stage.w;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
}

// 每片先裁成小图，之后每帧只贴图，不用反复裁剪
function cut(s, image) {
  s.cut = true;
  const n = 420;
  for (const one of s.pieces) {
    const xs = one.corners.map((c) => c.x);
    const ys = one.corners.map((c) => c.y);
    const box = { x: Math.min(...xs), y: Math.min(...ys) };
    box.w = Math.max(...xs) - box.x;
    box.h = Math.max(...ys) - box.y;
    const c = new OffscreenCanvas(Math.max(1, Math.ceil(box.w * n)), Math.max(1, Math.ceil(box.h * n)));
    const g = c.getContext("2d");
    g.scale(n, n);
    g.translate(-box.x, -box.y);
    g.beginPath();
    one.corners.forEach((p) => g.lineTo(p.x * 1.02, p.y * 1.02));
    g.closePath();
    g.clip();
    g.drawImage(image, -0.545 - one.x, -0.545 - one.y, 1.09, 1.09);
    [one.sprite, one.box] = [c, box];
  }
}
