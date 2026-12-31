import { burst, dot, FONT, glow, halo, INK } from "./parts.js";
import { beat, clamp, lerp, smooth, span, spring } from "./time.js";

// 在聊天里说一句，也长出一座楼。中性的聊天气泡，不是哪个软件。
export const LAND = 26; // 第几拍落到星球上
const PHONE = { x: 430, w: 440, h: 860 };
const bubble = (c, x, y, w, h, color, mine) => {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, mine ? [40, 40, 12, 40] : [40, 40, 40, 12]);
  c.fill();
};
export function chat(c, t, target) {
  const n = t / beat(1);
  if (n < 21.8 || n > 29.5) return;
  const come = spring(t - beat(21.9), 1.2, 0.55);
  const go = smooth(span(n, 27.4, 28.6));
  const y = 540 + (1 - come) * 1100 + go * go * 1200;
  const lean = -0.05 - (1 - come) * 0.3 - go * 0.25;
  const push = n > 24.9 ? Math.exp(-(t - beat(24.9)) * 7) * Math.sin((t - beat(24.9)) * 26) * 0.03 : 0;
  const { x, w, h } = PHONE;
  c.save();
  c.translate(x, y);
  c.rotate(lean);
  c.scale(1 + push, 1 - push);
  c.shadowColor = "rgb(23 48 92 / 0.25)";
  c.shadowBlur = 50;
  c.shadowOffsetY = 24;
  c.fillStyle = "#ffffff";
  c.beginPath();
  c.roundRect(-w / 2 - 16, -h / 2 - 16, w + 32, h + 32, 76);
  c.fill();
  c.shadowColor = "transparent";
  c.beginPath();
  c.roundRect(-w / 2, -h / 2, w, h, 60);
  c.clip();
  const fill = c.createLinearGradient(0, -h / 2, 0, h / 2);
  fill.addColorStop(0, "#fff3df");
  fill.addColorStop(1, "#ffdfe6");
  c.fillStyle = fill;
  c.fillRect(-w / 2, -h / 2, w, h);
  c.fillStyle = INK;
  c.beginPath();
  c.roundRect(-52, -h / 2 + 18, 104, 26, 13);
  c.fill();
  // 前面聊过的，只有形状
  [[0, -290, 210, 0], [1, -190, 170, 0.1], [0, -90, 250, 0.2]].forEach(([mine, by, bw, late]) => {
    const k = spring(t - beat(22.2) - late, 2, 0.5);
    c.save();
    c.translate(mine ? w / 2 - 28 : -w / 2 + 28, by + 74);
    c.scale(k, k);
    bubble(c, mine ? -bw : 0, -74, bw, 74, mine ? "#ffe08a" : "#ffffff", mine);
    c.fillStyle = mine ? "#f2bd3a" : "#d9e2f0";
    c.beginPath();
    c.roundRect((mine ? -bw : 0) + 28, -46, bw - 56, 18, 9);
    c.fill();
    c.restore();
  });
  // 说的这一句
  const say = spring(t - beat(23), 2, 0.42);
  const leave = smooth(span(n, 24.6, 25));
  c.save();
  c.translate(w / 2 - 28, 150);
  c.scale(say * (1 - leave * 0.9), say * (1 - leave * 0.9));
  c.globalAlpha = 1 - leave;
  bubble(c, -300, -116, 300, 116, "#ff8a3d", true);
  c.font = `700 62px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#ffffff";
  [..."会做饭了"].forEach((char, i) => {
    const k = spring(t - beat(23.15 + i * 0.25), 2.2, 0.42);
    c.save();
    c.translate(-150 + (i - 1.5) * 62, -56);
    c.scale(k, k);
    c.fillText(char, 0, 0);
    c.restore();
  });
  c.restore();
  // 收到了：三颗小点跳一跳
  const got = spring(t - beat(LAND + 0.2), 2, 0.4);
  if (got > 0) {
    c.save();
    c.translate(-w / 2 + 28, 200);
    c.scale(got, got);
    bubble(c, 0, -96, 150, 96, "#ffffff", false);
    for (let i = 0; i < 3; i++) dot(c, 42 + i * 33, -48 - Math.max(0, Math.sin(t * 9 - i * 0.8)) * 12, 11, ["#ff7fa0", "#ffc928", "#4bb4ff"][i]);
    c.restore();
  }
  c.restore();
  // 那句话变成一点光，跳到星球上
  const at = (q) => {
    const e = q * q * (3 - 2 * q);
    return [lerp(x + 60, target.x, e), lerp(y + 90, target.y, e) - Math.sin(e * Math.PI) * 330];
  };
  const q = span(n, 24.75, LAND);
  if (q > 0 && q < 1) {
    for (let i = 16; i > 0; i--) dot(c, ...at(clamp(q - i * 0.018)), 16 * (1 - i / 17), i % 2 ? "#ffd84d" : "#ff8a3d");
    const [lx, ly] = at(q);
    c.drawImage(glow, lx - 130, ly - 130, 260, 260);
    dot(c, lx, ly, 19, "#ffffff");
  }
  halo(c, target.x, target.y, t - beat(LAND), 300);
  burst(c, target.x, target.y, t - beat(LAND), { count: 26, reach: 230, size: 13, long: 1.1, seed: 77 });
}
