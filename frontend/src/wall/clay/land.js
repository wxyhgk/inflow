import { rng } from "../../lib/random.js";
import { alpha, C, clamp, lit, TINTS } from "./colors.js";

const TAU = Math.PI * 2;

// 从中间淡到边上的一团光
export function glow(g, x, y, r, color, a = 1) {
  if (a <= 0.01 || r <= 0) return;
  const f = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [stop, k] of [[0, 1], [0.4, 0.4], [1, 0]]) f.addColorStop(stop, alpha(color, a * k));
  g.fillStyle = f;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

// 横跨所有屏的一片海。上下的颜色按整个世界算，高矮不同的屏也接得上
export function sea(g, { width, high, deep, seed }) {
  const f = g.createLinearGradient(0, high, 0, deep);
  f.addColorStop(0, "#6ccbfb");
  f.addColorStop(1, "#2f7fe6");
  g.fillStyle = f;
  g.fillRect(-60, high - 60, width + 120, deep - high + 120);
  const roll = rng(seed + 71);
  g.lineCap = "round";
  g.lineWidth = 0.8;
  for (let i = 0, count = (width * (deep - high)) / 560; i < count; i++) {
    const [x, y, long] = [roll() * width, high + roll() * (deep - high), 1.4 + roll() * 2.4];
    g.strokeStyle = alpha("#ffffff", 0.12 + roll() * 0.4);
    g.beginPath();
    g.moveTo(x - long, y);
    g.lineTo(x + long, y);
    g.stroke();
  }
}

// 一圈或几圈点连成的形状；几圈叠在一起时要同一个方向绕，才不会挖出洞
export function path(...outlines) {
  const p = new Path2D();
  for (const points of outlines) {
    points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    p.closePath();
  }
  return p;
}

const SHORE = [[30, "#60d6f0", 0.35], [22, "#78ece8", 0.5], [14.5, "#ffffff", 1], [12.5, C.wet, 1], [11, C.sand, 1]];

// 一层层铺，几块陆地因此连成一片。lands: [{shape, color, spots: [x, y, r, 颜色]}]
export function ground(g, lands) {
  g.lineJoin = "round";
  for (const [wide, color, a] of SHORE) {
    g.strokeStyle = g.fillStyle = alpha(color, a);
    g.lineWidth = wide;
    for (const { shape } of lands) {
      g.stroke(shape);
      if (wide < 15) g.fill(shape);
    }
  }
  for (const { shape, color } of lands) {
    g.save();
    g.translate(0, 1.4);
    g.fillStyle = lit(color, -0.18);
    g.fill(shape);
    g.restore();
  }
  for (const { shape, color, spots } of lands) {
    g.fillStyle = color;
    g.fill(shape);
    g.save();
    g.clip(shape);
    for (const [x, y, r, c] of spots) glow(g, x, y, r, c);
    g.restore();
  }
}

const roll = rng(37);
const DOTS = Array.from({ length: 26 }, (_, i) => [roll() * TAU, 0.5 + roll() * 0.7, TINTS[i % 5], 0.7 + roll() * 0.7]);
export const BURST = 1.2;

// 彩点溅开再落下。since 是过了多少秒
export function burst(g, x, y, since, far = 30, count = 26) {
  if (since <= 0 || since >= BURST) return;
  const p = since / BURST;
  const q = 1 - (1 - p) ** 3;
  for (const [dir, k, color, s] of DOTS.slice(0, count)) {
    g.fillStyle = alpha(color, (1 - p) * 2.4);
    g.beginPath();
    g.arc(x + Math.cos(dir) * far * k * q, y + Math.sin(dir) * far * k * q * 0.8 - hop(p, 12) + p * p * 14, 1.6 * s, 0, 7);
    g.fill();
  }
}

// 点到的地方荡开两圈
export function ring(g, x, y, since, far = 22) {
  for (const late of [0, 0.14]) {
    const p = (since - late) / 0.8;
    if (p <= 0 || p >= 1) continue;
    g.strokeStyle = alpha("#ffffff", 0.9 * (1 - p));
    g.lineWidth = 2.4 * (1 - p);
    g.beginPath();
    g.arc(x, y, far * (1 - (1 - p) ** 3), 0, 7);
    g.stroke();
  }
}

// 抛起来的弧线，p 从 0 到 1
export const hop = (p, high) => Math.sin(clamp(p) * Math.PI) * high;
// 落地时压一下又弹回来
export const pop = (since) => (since <= 0 || since > 0.9 ? 0 : 0.3 * Math.exp(-since * 6) * Math.cos(since * 20));
