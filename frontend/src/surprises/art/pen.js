// 画小物共用的笔法。坐标以中心为 (0, 0)，大约在 ±110 以内。
export const TAU = Math.PI * 2;

const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
// 两种颜色混在一起，t 是第二种占多少
export const blend = (a, b, t) => hex(parts(a).map((v, i) => v + (parts(b)[i] - v) * t));

export const pick = (dice, list) => list[Math.floor(dice() * list.length)];
export const between = (dice, a, b) => a + dice() * (b - a);
export function shuffle(dice, list) {
  const all = [...list];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(dice() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
}

export const line = (points) => (g) => points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
export const polygon = (points) => (g) => {
  line(points)(g);
  g.closePath();
};
export const circle = (x, y, r) => (g) => g.arc(x, y, r, 0, TAU);
export const oval = (x, y, a, b) => (g) => g.ellipse(x, y, a, b, 0, 0, TAU);
export const box = (x, y, w, h, r = 6) => (g) => g.roundRect(x, y, w, h, r);

export function fill(g, trace, color, alpha = 1) {
  g.globalAlpha = alpha;
  g.fillStyle = color;
  g.beginPath();
  trace(g);
  g.fill();
  g.globalAlpha = 1;
}

export function stroke(g, trace, color, width, alpha = 1) {
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  trace(g);
  g.stroke();
  g.globalAlpha = 1;
}

export function inside(g, trace, draw) {
  g.save();
  g.beginPath();
  trace(g);
  g.clip();
  draw();
  g.restore();
}

export function moved(g, { x = 0, y = 0, turn = 0, sx = 1, sy = sx }, draw) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(sx, sy);
  draw();
  g.restore();
}

// 纹样，铺满 ±130，由 inside 裁出形状
const REACH = 130;
export const PATTERNS = {
  dots(g, color, size) {
    for (let y = -REACH, row = 0; y < REACH; y += size, row++)
      for (let x = -REACH + (row % 2) * size * 0.5; x < REACH; x += size) fill(g, circle(x, y, size * 0.2), color);
  },
  stripes(g, color, size) {
    for (let x = -REACH; x < REACH; x += size) fill(g, (p) => p.rect(x, -REACH, size * 0.45, REACH * 2), color);
  },
  checks(g, color, size) {
    const s = size * 0.8;
    for (let y = -REACH, row = 0; y < REACH; y += s, row++)
      for (let x = -REACH + (row % 2) * s; x < REACH; x += s * 2) fill(g, (p) => p.rect(x, y, s, s), color);
  },
  waves(g, color, size) {
    for (let y = -REACH; y < REACH; y += size)
      stroke(g, (p) => {
        for (let x = -REACH; x <= REACH; x += 5) p[x === -REACH ? "moveTo" : "lineTo"](x, y + Math.sin(x / size * 3.4) * size * 0.2);
      }, color, size * 0.24);
  },
  scales(g, color, size) {
    for (let y = -REACH, row = 0; y < REACH; y += size * 0.5, row++)
      for (let x = -REACH + (row % 2) * size * 0.5; x < REACH; x += size) stroke(g, (p) => p.arc(x, y, size * 0.48, 0, Math.PI), color, size * 0.1);
  },
  petals(g, color, size) {
    const s = size * 1.35;
    for (let y = -REACH, row = 0; y < REACH; y += s, row++)
      for (let x = -REACH + (row % 2) * s * 0.5; x < REACH; x += s)
        for (let k = 0; k < 5; k++) fill(g, circle(x + Math.cos((k / 5) * TAU) * s * 0.15, y + Math.sin((k / 5) * TAU) * s * 0.15, s * 0.11), color);
  },
};

// 一块带纹样、有明暗的面。p 是 plan 出来的那一套颜色和纹样。
export function solid(g, p, trace, color, { pattern = false, shade = 0.2 } = {}) {
  fill(g, trace, color);
  inside(g, trace, () => {
    if (pattern) moved(g, { turn: p.angle }, () => PATTERNS[p.pattern](g, blend(color, p.light, 0.42), p.size));
    const light = g.createLinearGradient(-90, -60, 90, 80);
    light.addColorStop(0, `${p.light}40`);
    light.addColorStop(0.4, `${p.light}00`);
    light.addColorStop(0.5, `${p.ink}00`);
    light.addColorStop(1, p.ink + Math.round(shade * 255).toString(16).padStart(2, "0"));
    fill(g, (q) => q.rect(-REACH, -REACH, REACH * 2, REACH * 2), light);
  });
}

// 把一件事的图标嵌进去。图标本身是圆的，四周留了一点边。
export function badge(g, p, image, x, y, r) {
  fill(g, circle(x, y + r * 0.08, r * 1.12), p.ink, 0.16);
  fill(g, circle(x, y, r * 1.1), p.light);
  if (!image) return;
  const size = (r * 96) / 44;
  g.drawImage(image, x - size / 2, y - size / 2, size, size);
}

export const shadow = (g, p, y, w) => fill(g, oval(0, y, w, w * 0.14), p.ink, 0.16);

export function halo(g, color, x, y, r, alpha) {
  const light = g.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, `${color}00`);
  fill(g, circle(x, y, r), light, alpha);
}
