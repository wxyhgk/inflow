import { mix, smooth, span, TAU } from "../draw.js";
import { words } from "../layers/words.js";

const SECONDS = 2.35;

// 这句话碎成光点，绕着将要出现的画面旋转，再各自落位。
export const shatter = {
  id: "shatter",
  seconds: SECONDS,
  start(stage, show) {
    show.bits = scatter(stage, show);
    show.aimed = false;
  },
  draw(stage, g, p, dt, show) {
    const t = p * SECONDS;
    show.veil = smooth(span(t, 0, 0.5));
    if (!show.aimed) aim(stage, show);
    g.globalAlpha = 1 - span(t, 2, SECONDS);
    const { time, focus, colors } = stage;
    for (const bit of show.bits) {
      const pull = smooth(span(t, 0.45 + bit.late, 1.75 + bit.late * 0.4));
      const flow = (1 - pull) * 620;
      bit.vx += (Math.sin(bit.y * 0.011 + time * 2.1) + Math.cos(bit.x * 0.007 - time)) * flow * dt;
      bit.vy += (Math.cos(bit.x * 0.01 - time * 1.7) + Math.sin(bit.y * 0.008 + time)) * flow * dt;
      const [ox, oy] = [focus.x - bit.x, focus.y - bit.y];
      bit.vx += (ox * 2.2 - oy * 4.2) * (1 - pull) * dt;
      bit.vy += (oy * 2.2 + ox * 4.2) * (1 - pull) * dt;
      const drag = Math.exp(-dt * mix(1.6, 7, pull));
      bit.vx *= drag;
      bit.vy *= drag;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      if (show.aimed && pull > 0) {
        const snap = 1 - Math.exp(-dt * pull * pull * 11);
        bit.x += (bit.tx - bit.x) * snap;
        bit.y += (bit.ty - bit.y) * snap;
      }
      const size = bit.size * mix(1, 1.7, pull);
      g.fillStyle = pull > 0.55 && bit.color ? bit.color : colors.bit;
      g.fillRect(bit.x - size / 2, bit.y - size / 2, size, size);
    }
    g.globalAlpha = 1;
  },
};

// 从写着字的地方取样，每个光点原来都是笔画的一部分
function scatter(stage, show) {
  const c = new OffscreenCanvas(Math.max(1, Math.round(stage.w)), Math.max(1, Math.round(stage.h)));
  const g = c.getContext("2d", { willReadFrequently: true });
  // 每个字都按完全显现来取样
  words.draw({ ...stage, words: show.words, time: Infinity }, g);
  const { data } = g.getImageData(0, 0, c.width, c.height);
  const lit = [];
  for (let i = 3; i < data.length; i += 4) if (data[i] > 120) lit.push((i - 3) / 4);
  return Array.from({ length: stage.w < 700 ? 1700 : 3200 }, (_, i) => {
    const at = lit.length ? lit[Math.floor(Math.random() * lit.length)] : 0;
    const x = lit.length ? at % c.width : stage.orb.x;
    const y = lit.length ? Math.floor(at / c.width) : stage.orb.y;
    const spin = Math.random() * TAU;
    const push = 40 + Math.random() * 260;
    return { x, y, vx: Math.cos(spin) * push, vy: Math.sin(spin) * push - 90, late: Math.random() * 0.45, tx: 0, ty: 0, size: i % 9 ? 1.6 : 2.8 };
  });
}

// 每个光点在画面里认领一个像素
function aim(stage, show) {
  const image = stage.images.get(show.item.key);
  if (!image) return;
  show.aimed = true;
  const n = 96;
  const g = new OffscreenCanvas(n, n).getContext("2d", { willReadFrequently: true });
  g.drawImage(image, 0, 0, n, n);
  const { data } = g.getImageData(0, 0, n, n);
  for (const bit of show.bits) {
    const angle = Math.random() * TAU;
    const reach = Math.sqrt(Math.random()) * 0.455;
    const [u, v] = [0.5 + Math.cos(angle) * reach, 0.5 + Math.sin(angle) * reach];
    const i = (Math.floor(v * n) * n + Math.floor(u * n)) * 4;
    // 深色剪影在夜空里看不见，提亮一点
    const lift = (k) => Math.round(mix(data[i + k], 255, 0.12));
    bit.color = `rgb(${lift(0)},${lift(1)},${lift(2)})`;
    bit.tx = stage.focus.x + (u - 0.5) * stage.picture;
    bit.ty = stage.focus.y + (v - 0.5) * stage.picture;
  }
}
