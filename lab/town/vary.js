import { STYLE } from "./style.js";

// 让同一类的房子也各有各的样子：转色相、变高矮、左右翻、门前摆不同的东西。
const { paint } = STYLE;
const kept = new Set([paint.white, paint.ink, paint.wood, paint.stone, paint.trunk, paint.pine, paint.water, paint.glass, paint.warm, ...paint.leaf]);

export function look(random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const [low, high] = STYLE.tall;
  return { hue: pick(STYLE.hues), tall: low + random() * (high - low), flip: random() < 0.5 };
}

// 颜色转 angle 度。灰的、草木的、水和灯光不动
export function dye(angle) {
  if (!angle) return (color) => color;
  const seen = new Map();
  return (color) => {
    if (kept.has(color)) return color;
    if (!seen.has(color)) seen.set(color, turn(color, angle));
    return seen.get(color);
  };
}

function turn(color, angle) {
  const [r, g, b] = [16, 8, 0].map((k) => ((color >> k) & 255) / 255);
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
  const span = max - min;
  if (span < 0.16) return color;
  const hue = 60 * (max === r ? ((g - b) / span + 6) % 6 : max === g ? (b - r) / span + 2 : (r - g) / span + 4);
  if (hue > 80 && hue < 165) return color;
  let to = (hue + angle + 360) % 360;
  if (to > 62 && to < 140) to = to < 100 ? 50 : 152; // 躲开发脏的黄绿
  if (to > 280 && to < 328) to = to < 300 ? 268 : 336; // 品红太刺眼，挪到紫或粉
  const f = (n) => {
    const k = (n + to / 60) % 6;
    return max - span * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)].reduce((all, k) => (all << 8) | Math.round(k * 255), 0);
}
