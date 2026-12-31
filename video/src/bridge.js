import { badge, burst, halo, heartAt, TAU } from "./parts.js";
import { beat, BEAT, lerp, smooth, span, spring } from "./time.js";

// 遇到想做同一件事的人：两座岛搭起一座桥，走到中间，交换名片
const PLANKS = 30;
const MEET = 51;
const TINTS = ["#ff7fa0", "#3ccb7f"];
const LIKES = [["swim", "camp", "music"], ["swim", "hike", "photo"]];

export function bridge(c, t, a, b, { art, images }) {
  const n = t / BEAT;
  if (n < 46.4) return;
  const p = [a.x + Math.cos(-0.62) * a.px * 0.985, a.y + Math.sin(-0.62) * a.px * 0.985];
  const q = [b.x + Math.cos(Math.PI + 0.62) * b.px * 0.985, b.y + Math.sin(Math.PI + 0.62) * b.px * 0.985];
  // 桥接上的那一下会软一软
  const since = t - beat(49);
  const jelly = since > 0 ? Math.exp(-since * 4) * Math.sin(since * 20) * 16 : 0;
  const on = (k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k) - Math.sin(k * Math.PI) * (175 - jelly)];
  const planks = Array.from({ length: PLANKS }, (_, i) => {
    const k = (i + 0.5) / PLANKS;
    return { k, i, grown: spring(t - beat(46.6 + (1 - Math.abs(k - 0.5) * 2) * 2.2), 2.4, 0.42) }; // 从两头往中间搭
  });
  c.strokeStyle = "#ffffff";
  c.lineWidth = 7;
  c.lineCap = "round";
  for (const half of n > 48.9 ? [() => true] : [(k) => k < 0.5, (k) => k > 0.5]) {
    c.beginPath();
    planks.filter(({ k, grown }) => half(k) && grown > 0.05).forEach(({ k, grown }) => {
      const [x, y] = on(k);
      c.lineTo(x, y - 40 * Math.min(1.2, grown));
    });
    c.stroke();
  }
  for (const { k, i, grown } of planks) {
    if (grown <= 0) continue;
    const [x, y] = on(k);
    const [x1, y1] = on(k + 0.01);
    c.save();
    c.translate(x, y + (1 - grown) * 70);
    c.rotate(Math.atan2(y1 - y, x1 - x));
    c.scale(grown, grown);
    if (i % 4 === 1) {
      c.fillStyle = "#ffffff";
      c.fillRect(-3, -40, 6, 42);
    }
    for (const [top, high, color] of [[-2, 20, "#c9743a"], [-8, 19, i % 2 ? "#ffb35c" : "#ffcf7d"]]) {
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(-13, top, 26, high, 7);
      c.fill();
    }
    c.restore();
  }
  // 两个人从两头走到中间
  const s = span(n, 47.9, 50.9);
  const w = s < 0.5 ? 2 * s * s : 1 - 2 * (1 - s) ** 2;
  const pop = spring(t - beat(47.4), 2, 0.45);
  const joy = [51, 51.75, 55.5, 56.1].reduce((sum, b0) => sum + Math.sin(Math.PI * span(n, b0, b0 + 0.6)) * 52, 0);
  const walking = w > 0 && w < 1;
  const [left, right] = [on(lerp(0.03, 0.435, w)), on(lerp(0.97, 0.565, w))];
  if (pop > 0) [[left, 1], [right, 3]].forEach(([[x, y], tint]) =>
    art.person(c, tint, x, y - 4 - joy - (walking ? Math.abs(Math.sin(w * 26)) * 12 : 0), 5.4 * pop, walking ? Math.sin(w * 52) * 0.04 : -0.05 * Math.sign(joy)));
  // 头顶上是同一件想做的事：两枚一样的图标，走到一起合成一颗心
  const [mx, my] = on(0.5);
  const meet = beat(MEET);
  const icon = spring(t - beat(48), 2.1, 0.42);
  const join = smooth(span(t, meet - 0.1, meet + 0.16));
  if (icon > 0 && join < 1) for (const [x, y] of [left, right]) badge(c, images.get("swim"), lerp(x, mx, join), lerp(y - 190, my - 215, join), 56 * icon * (1 - join * 0.4));
  heartAt(c, mx, my - 215, 66 * spring(t - meet - 0.1, 1.8, 0.36) * (1 + 0.06 * Math.sin(t * 9)) * (1 - smooth(span(n, 52.8, 53.2))));
  halo(c, mx, my - 215, t - meet, 380, "#ffffff", 0.9);
  halo(c, mx, my - 215, t - meet - 0.12, 260, "#ff7fa0", 0.8);
  burst(c, mx, my - 240, t - meet, { count: 34, reach: 330, size: 15, long: 1.3, seed: 5 });
  burst(c, mx, my, since, { count: 20, reach: 170, size: 9, seed: 9 });
  // 名片：从自己头上跳起来，翻个身，落到对方那边
  const swap = span(n, 53.9, 55.3);
  const e = swap * swap * (3 - 2 * swap);
  const land = t - beat(55.3);
  const kick = land > 0 ? Math.exp(-land * 7) * Math.sin(land * 24) * 0.12 : 0;
  for (const side of e < 0.5 ? [1, 0] : [0, 1]) {
    const k = spring(t - beat(53), 1.7, 0.45);
    if (k <= 0) continue;
    const dir = side ? 1 : -1;
    const turn = Math.cos(e * TAU);
    c.save();
    c.translate(mx + dir * 330 * Math.cos(e * Math.PI), lerp(my - 90, 330, k) + dir * Math.sin(e * Math.PI) * 120 + Math.sin(t * 3 + side) * 6);
    c.rotate(dir * 0.05 * Math.cos(e * Math.PI));
    c.scale(k * (1 + kick) * Math.max(0.04, Math.abs(turn)), k * (1 - kick));
    card(c, side, turn > 0, art, images);
    c.restore();
  }
  for (const dir of [-1, 1]) burst(c, mx + dir * 330, 330, land, { count: 18, reach: 250, size: 11, seed: 20 + dir });
}
function card(c, side, front, art, images) {
  const block = (x, y, w, h, r, color) => {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  c.shadowColor = "rgb(23 48 92 / 0.22)";
  c.shadowBlur = 34;
  c.shadowOffsetY = 16;
  block(-215, -130, 430, 260, 44, "#ffffff");
  c.shadowColor = "transparent";
  if (!front) return block(-199, -114, 398, 228, 34, TINTS[side]);
  c.save();
  block(-195, -110, 150, 220, 30, side ? "#c9f2da" : "#ffd9e2");
  c.clip();
  art.person(c, side ? 3 : 1, -120, 120, 8, 0);
  c.restore();
  block(-15, -84, 150, 26, 13, TINTS[side]);
  block(-15, -40, 190, 18, 9, "#dfe7f3");
  LIKES[side].forEach((key, i) => c.drawImage(images.get(key), -22 + i * 72, 12, 68, 68));
}
