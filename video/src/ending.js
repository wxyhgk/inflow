import { orb as orbLayer } from "../../frontend/src/stage/layers/orb.js";
import { badge, burst, CANDY, dot, FONT, glow, halo, INK, mix, TAU } from "./parts.js";
import { H, theme, W } from "./planets.js";
import { beat, BEAT, clamp, lerp, smooth, span, spring } from "./time.js";
import { JOINED } from "./walls.js";

// 和 AI 聊聊，光球跟着语气变色；然后停到胸前的圆形设备上；最后两枚设备合成标志
export const TALK = { x: W / 2, y: 520, r: 150 };
const MOODS = [["#ffc928", "#ff8a3d"], ["#ff9fc0", "#ff5c8a"], ["#7fdcff", "#4b9bff"], ["#a8efb4", "#3ccb7f"]];
const TURNS = [84, 85, 86]; // 换语气的拍子
const PEOPLE = [{ x: 600, tint: 1 }, { x: 1320, tint: 3 }];
const SIZE = 52;
const CHEST = 215; // 胸口离脚多高
const FOOT = H + 40;
const MARK = { r: 150, y: 430 };

export function orbAt(c, { x, y, size, level, gather, t, orb }) {
  if (size <= 0) return;
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  const colors = orb ? { ...theme.tree.colors, orb, waves: [orb[1][1], orb[2][1], "#ffffff"] } : theme.tree.colors;
  orbLayer.draw({ gather, level, time: t, colors, away: 0, orb: { x: 0, y: 0 }, glow, holding: false, still: true, sparks: [] }, c);
  c.restore();
}
const NOTES = [["camp", -2.5], ["music", -0.64], ["train", -1.57]]; // 聊到的事，从光球里蹦出来
export function talk(c, t, images) {
  const n = t / BEAT;
  if (n < JOINED - 0.05 || n > 88.6) return;
  const split = smooth(span(n, 87.5, 88.1));
  const mood = TURNS.reduce((sum, b) => sum + smooth(span(n, b - 0.12, b + 0.25)), 0);
  const i = Math.min(2, Math.floor(mood));
  const tone = [0, 1].map((k) => mix(MOODS[i][k], MOODS[i + 1][k], mood - i));
  // 我说的话从下面一格格亮上去，它听完就换一种颜色回应
  const speak = [JOINED, ...TURNS].reduce((sum, b) => sum + (n > b ? Math.exp(-(t - beat(b)) * 3.6) : 0), 0);
  const level = clamp(speak) * (0.8 + 0.2 * Math.sin(t * 21));
  TURNS.forEach((b, k) => halo(c, TALK.x, TALK.y, t - beat(b), 640, MOODS[k + 1][1], 1.2));
  if (split < 1) {
    const kick = Math.exp(-(t - beat(JOINED)) * 5) * Math.sin((t - beat(JOINED)) * 22) * 0.12;
    orbAt(c, { ...TALK, size: (TALK.r / 36) * (1 + kick) * (1 - split * 0.7), level, gather: 0.5, t, orb: [[0, "#ffffff"], [0.45, tone[0]], [1, tone[1]]] });
  }
  TURNS.forEach((b, k) => {
    const [key, a] = NOTES[k];
    const out = spring(t - beat(b), 1.5, 0.42);
    const back = smooth(span(n, 87.1, 87.6));
    const far = 400 * out * (1 - back);
    if (out > 0) badge(c, images.get(key), TALK.x + Math.cos(a) * far * 1.25, TALK.y + Math.sin(a) * far * 0.92 + Math.sin(t * 3 + k) * 8, 74 * out * (1 - back));
  });
  for (let k = 0; k < 13; k++) {
    const up = spring(t - beat(83.7) - Math.abs(k - 6) * 0.03, 2, 0.5) * (1 - smooth(span(n, 87, 87.5)));
    const talkNow = TURNS.reduce((sum, b) => sum + Math.sin(Math.PI * span(n, b - 0.75, b)), 0);
    const tall = (16 + talkNow * (50 + 46 * Math.sin(t * 17 + k * 1.7)) * (1 - Math.abs(k - 6) / 9)) * up;
    if (tall <= 0) continue;
    c.fillStyle = CANDY[k % CANDY.length];
    c.beginPath();
    c.roundRect(TALK.x + (k - 6) * 34 - 9, 930 - tall / 2, 18, tall, 9);
    c.fill();
  }
}

// 胸前的圆形设备：还只是概念
export function wear(c, t, art, icon) {
  const n = t / BEAT;
  if (n < 87.4 || n > 94) return;
  const go = smooth(span(n, 92.1, 93));
  PEOPLE.forEach(({ x, tint }, i) => {
    const come = spring(t - beat(87.3 + i * 0.15), 1.1, 0.58);
    const lit = beat(89.5 + i);
    const joy = Math.sin(Math.PI * span(n, 91 + i * 0.12, 91.6 + i * 0.12)) * 46;
    const foot = FOOT + (1 - come) * 900 + go * go * 1100 - joy;
    art.person(c, tint, x, foot, SIZE, 0.012 * Math.sin(t * 3 + i));
    // 光球分成两团，各自停到胸前；最后飞去做标志
    const fly = smooth(span(n, 87.6, 88.7));
    const chest = { x, y: foot - CHEST };
    const end = { x: W / 2 + (i ? 1 : -1) * (MARK.r + 70), y: MARK.y };
    const px = lerp(lerp(TALK.x, chest.x, fly), end.x, go);
    const py = lerp(lerp(TALK.y, chest.y, fly) - Math.sin(fly * Math.PI) * 150, end.y, go);
    const r = lerp(lerp(50, 84, spring(t - beat(88.5), 1.8, 0.45)), MARK.r, go);
    const on = spring(t - lit, 2, 0.4);
    if (n > 87.6) {
      const wash = 1 - go;
      dot(c, px, py + 8 * wash, r + 14 * wash, `rgb(23 48 92 / ${0.18 * wash})`);
      dot(c, px, py, r + 12 * wash, "#ffffff");
      const face = c.createRadialGradient(px, py - r * 0.3, 0, px, py, r);
      const warm = clamp(on);
      face.addColorStop(0, mix("#c3d6ee", "#fff6d8", warm));
      face.addColorStop(1, mix("#8fb0d6", "#ffc928", warm));
      dot(c, px, py, r, face);
      if (go > 0) dot(c, px, py, r, `rgb(255 223 128 / ${go})`);
      const s = r * 1.35 * on * (1 - go);
      if (s > 1) c.drawImage(icon, px - s / 2, py - s / 2, s, s);
    }
    halo(c, px, py, t - lit, 360, "#ffc928", 1);
    burst(c, px, py, t - lit, { count: 20, reach: 260, size: 12, seed: 40 + i });
  });
  // 两枚亮着同一件事，中间连起一串光
  const link = smooth(span(n, 90.6, 91.1)) * (1 - smooth(span(n, 92, 92.3)));
  for (let k = 0; k < 9; k++) dot(c, lerp(PEOPLE[0].x + 150, PEOPLE[1].x - 150, k / 8), FOOT - CHEST - Math.sin((k / 8) * Math.PI) * 90, 10 * link * (1 + 0.5 * Math.sin(t * 12 - k)), CANDY[k % CANDY.length]);
  c.globalAlpha = smooth(span(n, 88.3, 88.9)) * (1 - smooth(span(n, 92, 92.5)));
  c.fillStyle = "#ffffff";
  c.beginPath();
  c.roundRect(W - 186, 52, 130, 60, 30);
  c.fill();
  c.fillStyle = INK;
  c.font = `600 32px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("概念", W - 121, 83);
  c.globalAlpha = 1;
}

export function mark(c, t) {
  const n = t / BEAT;
  if (n < 93) return;
  const hit = t - beat(94);
  const near = hit < 0 ? 0.55 * smooth(span(n, 93, 94)) ** 2 : 0.55 + 0.45 * spring(hit, 1.3, 0.34);
  const off = lerp(MARK.r + 70, (MARK.r * 7) / 13, near);
  const jolt = hit > 0 ? Math.exp(-hit * 5) * Math.sin(hit * 22) * 0.09 : 0;
  const [cx, cy, r] = [W / 2, MARK.y, MARK.r * (1 + 0.012 * Math.sin(hit * 3) * clamp(hit))];
  const circle = (side) => {
    c.beginPath();
    c.ellipse(cx + side * off, cy, r * (1 + jolt), r * (1 - jolt), 0, 0, TAU);
  };
  c.fillStyle = "#ffdf80";
  for (const side of [-1, 1]) {
    circle(side);
    c.fill();
  }
  if (off < r * 1.1) {
    c.save();
    circle(-1);
    c.clip();
    circle(1);
    c.clip();
    const lens = c.createLinearGradient(0, cy - r, 0, cy + r);
    lens.addColorStop(0, "#ffb52e");
    lens.addColorStop(1, "#ff8a3d");
    c.fillStyle = lens;
    c.fillRect(cx - r, cy - r * 1.2, r * 2, r * 2.4);
    c.restore();
  }
  halo(c, cx, cy, hit, 760, "#ffffff", 1.2);
  halo(c, cx, cy, hit - 0.12, 520, "#ffc928", 1.1);
  burst(c, cx, cy, hit, { count: 60, reach: 620, size: 18, long: 1.8, seed: 3 });
  c.font = `600 176px ${FONT}`;
  c.textBaseline = "alphabetic";
  c.textAlign = "left";
  c.fillStyle = INK;
  const all = c.measureText("inflow").width;
  [..."inflow"].forEach((char, i) => {
    const up = spring(t - beat(94.5 + i * 0.25), 1.8, 0.42);
    if (up <= 0) return;
    const x = W / 2 - all / 2 + c.measureText("inflow".slice(0, i)).width;
    const w = c.measureText(char).width;
    c.save();
    c.translate(x + w / 2, 790 + (1 - up) * 120);
    c.scale(up, up);
    c.fillText(char, -w / 2, 0);
    c.restore();
  });
  c.globalAlpha = smooth(span(n, 95, 96.5)) * 0.8;
  c.font = `400 28px ${FONT}`;
  c.textAlign = "right";
  c.fillText("概念演示 · 人物为虚构", W - 56, H - 48);
  c.globalAlpha = 1;
}
