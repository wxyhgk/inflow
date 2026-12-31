import { burst, dot, halo, TAU, word } from "./parts.js";
import { beat, chance, clamp, lerp, smooth, spring } from "./time.js";

// 各种各样的 Agent 从四面飞来，一个个接进同一颗星球。用中性的图形，不是哪个牌子。
// 第几拍接上、停在星球外面的哪个方向、什么颜色
export const DOCKS = [[30, -168, "#ff7fa0"], [31, -12, "#4bb4ff"], [32, -128, "#ffc928"], [32.5, -52, "#3ccb7f"], [33, -90, "#ff8a3d"], [33.5, 16, "#b79bff"], [34, 164, "#2fc4c4"]];
const FLY = 2; // 飞几拍
const LEAVE = 35.8;
const SIDES = [4, 3, 6, 0, 8, 4, 5];

function body(c, i, r) {
  c.beginPath();
  if (i === 0) c.roundRect(-r * 0.86, -r * 0.86, r * 1.72, r * 1.72, r * 0.5);
  else if (i === 3) c.arc(0, 0, r, 0, TAU);
  else if (i === 5) c.roundRect(-r * 1.25, -r * 0.72, r * 2.5, r * 1.44, r * 0.72);
  else {
    // 圆角多边形，或花瓣
    const n = SIDES[i];
    for (let k = 0; k <= 90; k++) {
      const a = (k / 90) * TAU - Math.PI / 2;
      const bend = i === 4 ? 1 + 0.13 * Math.cos(a * n) : 1 + (n === 3 ? 0.2 : 0.07) * Math.cos((a + Math.PI / 2) * n);
      c.lineTo(Math.cos(a) * r * bend, Math.sin(a) * r * bend);
    }
  }
  c.closePath();
  c.fill();
}

export function agents(c, t, pose, spots) {
  if (t < beat(28) || t > beat(LEAVE + 1.6)) return;
  DOCKS.forEach(([at, deg, color], i) => {
    const dock = beat(at);
    const k = (t - dock) / beat(FLY) + 1;
    if (k <= 0) return;
    const a = (deg * Math.PI) / 180;
    const gone = smooth((t - beat(LEAVE) - i * 0.03) / 0.4);
    const stay = [pose.x + Math.cos(a) * pose.px * 1.92, pose.y + Math.sin(a) * pose.px * 1.24];
    const from = [960 + Math.cos(a) * 1500, 500 + Math.sin(a) * 1200];
    const side = i % 2 ? 1 : -1;
    const bend = [lerp(from[0], stay[0], 0.5) - Math.sin(a) * 420 * side, lerp(from[1], stay[1], 0.5) + Math.cos(a) * 420 * side];
    const on = (q) => [0, 1].map((n) => (1 - q) ** 2 * from[n] + 2 * q * (1 - q) * bend[n] + q * q * stay[n]);
    const ease = (q) => 1 - (1 - clamp(q)) ** 2.6;
    const after = t - dock;
    const jolt = after > 0 ? Math.exp(-after * 6) * Math.sin(after * 26) : 0;
    let [x, y] = on(ease(k / 0.86));
    y += Math.sin(t * 2.6 + i * 1.9) * 7;
    // 接上以后留一根线，线上有光往星球里跑
    const line = smooth((k - 0.8) / 0.2) * (1 - gone);
    const to = spots[i]();
    const mid = [lerp(x, to.x, 0.5) + Math.sin(a) * 34 * side, lerp(y, to.y, 0.5) - 46];
    const cord = (q) => [(1 - q) ** 2 * x + 2 * q * (1 - q) * mid[0] + q * q * to.x, (1 - q) ** 2 * y + 2 * q * (1 - q) * mid[1] + q * q * to.y];
    if (line > 0.01) {
      for (const [wide, tint] of [[13, "#ffffff"], [7, color]]) {
        c.strokeStyle = tint;
        c.lineWidth = wide * (1 - gone);
        c.lineCap = "round";
        c.beginPath();
        for (let q = 0; q <= 24; q++) c.lineTo(...cord((q / 24) * line));
        c.stroke();
      }
      dot(c, ...cord(line), 11 * (1 - gone), "#ffffff");
      if (after > 0) for (let q = 0; q < 3; q++) dot(c, ...cord((after * 0.9 + q / 3) % 1), 8 * (1 - gone), "#ffffff");
    }
    // 身后的一串小点
    for (let q = 14; q > 0; q--) {
      const then = (k - q * 0.022) / 0.86;
      if (then <= 0 || k > 1.25) continue;
      const [tx, ty] = on(ease(then));
      dot(c, tx + (chance(q + i) - 0.5) * 14, ty + (chance(q + i + 40) - 0.5) * 14, 11 * (1 - q / 15) * clamp((1.25 - k) * 4), color);
    }
    const r = 48 * spring(k * beat(FLY), 1.8, 0.5) * (1 - gone);
    if (r > 0.5) {
      c.save();
      c.translate(x, y);
      c.rotate(Math.sin(t * 2 + i) * 0.1 + (1 - ease(k)) * side * 2.2);
      c.scale(1 + jolt * 0.34, 1 - jolt * 0.34);
      c.fillStyle = "#ffffff";
      body(c, i, r + 8);
      c.fillStyle = color;
      body(c, i, r);
      // 两只眼睛，偶尔眨一下
      const blink = (t * 0.8 + i * 0.37) % 1 > 0.95 ? 0.15 : 1;
      c.fillStyle = "#17305c";
      for (const eye of [-1, 1]) {
        c.beginPath();
        c.ellipse(eye * r * 0.32, -r * 0.02, r * 0.12, r * 0.2 * blink, 0, 0, TAU);
        c.fill();
      }
      c.restore();
    }
    halo(c, to.x, to.y, after, 150, color, 0.7);
    burst(c, to.x, to.y, after, { count: 12, reach: 120, size: 10, seed: i + 60 });
  });
  word(c, ["Agent", "都", "能", "接", "入"], 985, beat(31), beat(35.4), t, { size: 88, step: beat(0.25) });
}
