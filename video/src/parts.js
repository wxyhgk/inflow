import { H, theme, W } from "./planets.js";
import { chance, lerp, smooth, span, spring } from "./time.js";

// 各幕共用的小零件：底色、云、糖果点、光圈、字、心
export const INK = "#17305c";
export const CANDY = ["#ff7fa0", "#ffc928", "#4bb4ff", "#3ccb7f", "#ff8a3d", "#b79bff"];
export const FONT = '"PingFang SC", sans-serif';
export const TAU = Math.PI * 2;

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const mix = (a, b, k) => `rgb(${hex(a).map((v, i) => Math.round(lerp(v, hex(b)[i], k))).join(" ")})`;
const DAY = [[0, "#6ec3ff"], [0.48, "#a9ddff"], [1, "#ffe6cf"]];
const DEEP = ["#1d1658", "#3a2a86", "#8a4fb4"];
export function sky(c, night) {
  const fill = c.createLinearGradient(0, 0, 0, H);
  DAY.forEach(([at, color], i) => fill.addColorStop(at, mix(color, DEEP[i], night)));
  c.fillStyle = fill;
  c.fillRect(0, 0, W, H);
}
// 糯米团子一样的云，近的走得快
export function clouds(c, up, t, alpha) {
  if (alpha <= 0) return;
  c.globalAlpha = alpha;
  c.fillStyle = "#ffffff";
  for (let i = 0; i < 9; i++) {
    const deep = 0.5 + chance(i) * 0.9;
    const x = ((chance(i + 20) * 2300 + t * 16 * deep) % 2300) - 190;
    const y = chance(i + 40) * 1500 - 460 + up * deep;
    if (y < -160 || y > H + 160) continue;
    c.beginPath(); // 一朵一次填完，重叠的地方不会更白
    for (let k = 0; k < 5; k++) {
      const far = Math.abs(k - 2);
      const cx = x + (k - 2) * 52 * deep;
      const cy = y - Math.sin((k / 4) * Math.PI) * 20 * deep;
      c.moveTo(cx + (58 - far * 12) * deep, cy);
      c.ellipse(cx, cy, (58 - far * 12) * deep, (40 - far * 9) * deep, 0, 0, TAU);
    }
    c.fill();
  }
  c.globalAlpha = 1;
}
export const dot = (c, x, y, r, color) => {
  if (r <= 0) return;
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
};
// 砰的一下：糖果色小点散开，再落下来
export function burst(c, x, y, t, { count = 18, reach = 120, size = 8, long = 0.9, seed = 1 } = {}) {
  if (t <= 0 || t >= long) return;
  const k = t / long;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + chance(seed * 31 + i) * 0.6;
    const far = reach * (0.5 + chance(seed * 17 + i) * 0.7) * (1 - (1 - k) ** 3);
    dot(c, x + Math.cos(a) * far, y + Math.sin(a) * far + 90 * k * k, size * (0.5 + chance(i + seed) * 0.8) * (1 - k * k), CANDY[i % CANDY.length]);
  }
}
export function halo(c, x, y, t, reach, color = "#ffffff", long = 0.8) {
  if (t <= 0 || t >= long) return;
  const k = 1 - (1 - t / long) ** 3;
  c.globalAlpha = 1 - t / long;
  c.strokeStyle = color;
  c.lineWidth = 12 * (1 - k) + 1;
  c.beginPath();
  c.arc(x, y, reach * k, 0, TAU);
  c.stroke();
  c.globalAlpha = 1;
}
// 一个词，一块一块弹出来，再一起收走。from、to 是秒
export function word(c, parts, y, from, to, t, { size = 104, color = INK, gap = 0.14, step = 0.18 } = {}) {
  if (t < from || t > to + 1.2) return;
  c.font = `700 ${size}px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  const wide = parts.map((one) => c.measureText(one).width);
  let x = W / 2 - (wide.reduce((sum, w) => sum + w, 0) + (parts.length - 1) * size * gap) / 2;
  parts.forEach((one, i) => {
    const mid = x + wide[i] / 2;
    x += wide[i] + size * gap;
    const come = spring(t - from - i * step, 2, 0.42);
    const go = smooth(span(t, to + i * 0.04, to + 0.25 + i * 0.04));
    const k = come * (1 - go);
    if (k <= 0.01) return;
    c.save();
    c.translate(mid, y + (1 - come) * 60 - go * 40);
    c.scale(k, k);
    c.lineJoin = "round";
    c.lineWidth = size * 0.16;
    c.strokeStyle = "#ffffff";
    c.strokeText(one, 0, 0);
    c.fillStyle = color;
    c.fillText(one, 0, 0);
    c.restore();
  });
}
export const glow = (() => {
  const c = new OffscreenCanvas(256, 256);
  const q = c.getContext("2d");
  const light = q.createRadialGradient(128, 128, 0, 128, 128, 128);
  theme.tree.colors.glow.forEach(([at, color]) => light.addColorStop(at, color));
  q.fillStyle = light;
  q.fillRect(0, 0, 256, 256);
  return c;
})();
export function heartAt(c, x, y, r) {
  if (r <= 0) return;
  c.save();
  c.translate(x, y);
  c.scale(r / 16, r / 16);
  c.beginPath();
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * TAU;
    c.lineTo(16 * Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)));
  }
  c.closePath();
  c.lineJoin = "round";
  c.lineWidth = 5;
  c.strokeStyle = "#ffffff";
  c.stroke();
  c.fillStyle = "#ff5c8a";
  c.fill();
  c.restore();
}
// 一枚白底的圆图标
export function badge(c, image, x, y, r) {
  if (r <= 0) return;
  dot(c, x, y + r * 0.09, r, "rgb(23 48 92 / 0.16)");
  dot(c, x, y, r, "#ffffff");
  c.drawImage(image, x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
}
