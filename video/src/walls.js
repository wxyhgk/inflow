import { INK } from "./parts.js";
import { H, W } from "./planets.js";
import { wall } from "./screens.js";
import { beat, BEAT, clamp, lerp, smooth, span, spring } from "./time.js";

// 几块屏拼在一起：长画面、一颗心、一张圆桌、一个圈、一列火车
export const CUT = 57.35; // 整个画面被切成两块屏
export const JOINED = 83.5; // 全部并成一个光球
const CLOSE = 82.3;
const ALL = ["one", "mac", "pad", "two"];
const SETS = [["walk", 58, 1560, ["mac", "pad"]], ["heart", 62.5, 2250, ["mac", "pad"]], ["table", 68, 1610, ["one", "mac", "pad"]], ["ring", 72.5, 1720, ALL], ["train", 78, 1720, ALL]];
const MIDDLE = 480;
// 玩法里的秒：卡在拍子上，心跳、合拢都落在重音
const warp = (points) => (n) => {
  let i = 0;
  while (i < points.length - 2 && n > points[i + 1][0]) i++;
  const [[a, u], [b, v]] = [points[i], points[i + 1]];
  return u + ((n - a) / (b - a)) * (v - u);
};
const CLOCK = {
  walk: warp([[57, 1.2], [64, 15.5]]),
  heart: warp([[61.5, -1], [63, 0.1], [65, 1.9], [66, 2.55], [69, 4.5]]),
  table: warp([[67, -1.2], [69, 0], [69.5, 0.85], [74, 4.2]]),
  ring: warp([[71.5, -1.4], [73.2, 0], [76, 2.75], [77, 3.7], [79, 5.1]]),
  train: warp([[77, -0.8], [78.5, 0.4], [84, 11]]),
};
const shows = {};
export async function openWalls() {
  for (const [show, , , ids] of SETS) shows[show] = await wall(show, ids);
}
function placeOf(id, t) {
  // 每块屏从一种摆法弹到下一种
  let now = null;
  for (const [show, at, wide, ids] of SETS) {
    if (!ids.includes(id)) continue;
    const to = shows[show].place(id, W / 2, show === "heart" ? 520 : MIDDLE, wide);
    if (show === "heart") to.x += W / 2 - seam(wide); // 拉近，两块屏的缝正好在中间
    const k = spring(t - beat(at - 0.45), 1.15, 0.62);
    if (now) now = { ...now, x: lerp(now.x, to.x, k), y: lerp(now.y, to.y, k), w: lerp(now.w, to.w, k), h: lerp(now.h, to.h, k) };
    else if (at === 58) now = { ...to, here: 1 };
    else now = { ...to, x: to.x + (to.x < W / 2 ? -520 : 520) * (1 - k), y: to.y + 60 * (1 - k), here: k };
  }
  return now;
}
const seam = (wide) => {
  const [mac, pad] = ["mac", "pad"].map((id) => shows.heart.place(id, W / 2, 0, wide));
  return (mac.x + mac.w / 2 + pad.x - pad.w / 2) / 2;
};
function screen(c, id, r, round, open, paint) {
  const [x, y] = [r.x, r.y + r.h / 2];
  const box = (grow) => {
    c.beginPath();
    c.roundRect(r.x - r.w / 2 - grow, r.y - r.h / 2 - grow, r.w + grow * 2, r.h + grow * 2, Math.max(0, round + grow));
  };
  if (open > 0.01) {
    if (id === "mac") {
      c.fillStyle = `rgb(245 249 255 / ${open})`;
      c.beginPath();
      c.moveTo(x - 70, y);
      c.lineTo(x + 70, y);
      c.quadraticCurveTo(x + 78, y + 62, x + 128, y + 68);
      c.lineTo(x - 128, y + 68);
      c.quadraticCurveTo(x - 78, y + 62, x - 70, y);
      c.fill();
    }
    c.save();
    c.shadowColor = `rgb(23 48 92 / ${0.24 * open})`;
    c.shadowBlur = 46;
    c.shadowOffsetY = 22;
    c.fillStyle = "#ffffff";
    box(15 * open);
    c.fill();
    c.restore();
  }
  c.save();
  box(0);
  c.clip();
  paint();
  c.restore();
  if (open > 0.5 && r.w < r.h) {
    c.fillStyle = INK;
    c.beginPath();
    c.roundRect(r.x - 27, r.y - r.h / 2 + 9, 54, 15, 8);
    c.fill();
  }
}
const before = Object.assign(document.createElement("canvas"), { width: W, height: H });
export function walls(c, t, planets, orb) {
  const n = t / BEAT;
  if (n >= JOINED) return;
  const cut = smooth(span(n, CUT, 58.4));
  const pull = spring(t - beat(CUT), 0.8, 0.72);
  if (n < 59) planets(before.getContext("2d"), t);
  const close = span(n, CLOSE, JOINED);
  for (const id of ["one", "two", "mac", "pad"]) {
    let r = placeOf(id, t);
    if (r.here <= 0.001) continue;
    const first = id === "mac" || id === "pad";
    let round = id === "mac" ? 20 : id === "pad" ? 28 : 34;
    let open = 1;
    const half = id === "mac" ? 0 : W / 2;
    if (n < 61 && first) {
      const from = { x: half + W / 4, y: H / 2, w: W / 2, h: H };
      r = { x: lerp(from.x, r.x, pull), y: lerp(from.y, r.y, pull), w: lerp(from.w, r.w, pull), h: lerp(from.h, r.h, pull) };
      round *= cut;
      open = cut;
    }
    // 收尾：四块屏并成一个光球
    const k = smooth(clamp((close - (first ? 0.12 : 0)) / 0.88));
    if (k > 0) {
      r = { x: lerp(r.x, orb.x, k), y: lerp(r.y, orb.y, k), w: lerp(r.w, orb.r * 2, k), h: lerp(r.h, orb.r * 2, k) };
      round = lerp(round, Math.min(r.w, r.h) / 2, k);
      open = 1 - k;
    }
    screen(c, id, r, round, open, () => {
      const [left, top] = [r.x - r.w / 2, r.y - r.h / 2];
      SETS.forEach(([show, at, , ids], i) => {
        if (!ids.includes(id)) return;
        const slide = (b, who) => spring(t - beat(b - 0.1 + who.indexOf(id) * 0.12), 1.1, 0.8);
        const inn = i === 0 || !SETS[i - 1][3].includes(id) ? 1 : slide(at, ids);
        const next = SETS[i + 1];
        const out = next ? slide(next[1], next[3]) : 0;
        if (n < at - 1.2 || inn <= 0 || out >= 0.999) return;
        c.drawImage(shows[show].paint(id, CLOCK[show](n)), left + (1 - inn - out) * r.w * 1.02, top, r.w, r.h);
      });
      const old = 1 - smooth(span(n, 58.1, 58.8));
      if (old > 0 && first) {
        c.globalAlpha = old;
        c.drawImage(before, half, 0, W / 2, H, left, top, r.w, r.h);
      }
      c.globalAlpha = smooth(k * 1.5 - 0.3);
      if (k > 0) {
        c.fillStyle = "#ffc05a";
        c.fillRect(left - 2, top - 2, r.w + 4, r.h + 4);
      }
      c.globalAlpha = 1;
    });
  }
}
