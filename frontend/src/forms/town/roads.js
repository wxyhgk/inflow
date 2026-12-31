import { SIDES } from "./kinds.js";
import { STYLE } from "./style.js";

// 路和连线。points 是世界坐标 [x, y, z]，ups 是那里的「上」。
const WIDTH = 0.105;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, k) => a.map((v, i) => v + b[i] * k);
const unit = (v) => v.map((k) => k / (Math.hypot(...v) || 1));

const near = (p) => p.map((k) => Math.round(k * 50)).join();
// 铺过的不再铺。laid 是一个 Set，记着哪些段铺过
const again = (laid, kind, a, b) => {
  if (!laid) return false;
  const key = kind + [near(a), near(b)].sort().join("|");
  return laid.has(key) || !laid.add(key);
};

export function pave(m, points, ups, { laid, color = STYLE.road, lift = 0.014, width = WIDTH } = {}) {
  m.frame({ o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] });
  points.forEach((p, i) => {
    const up = ups[i];
    const at = add(p, up, lift);
    // 转角处铺一块圆的，接缝才不露
    const [a, b] = [unit(cross(up, Math.abs(up[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1])), null];
    const c = cross(up, a);
    const known = again(laid, "o", p, p);
    const middle = known || m.point(...at, ...up, color);
    for (let k = 0; k < 10 && !known; k++) {
      const [s, t] = [Math.cos(k * 0.6283) * width, Math.sin(k * 0.6283) * width];
      m.point(...at.map((v, q) => v + a[q] * s + c[q] * t), ...up, color);
      m.index.push(middle, middle + 1 + k, middle + 1 + ((k + 1) % 10));
    }
    if (!i || again(laid, "=", points[i - 1], p)) return;
    const before = add(points[i - 1], ups[i - 1], lift);
    const side = unit(cross(up, at.map((v, q) => v - before[q])));
    const first = m.point(...add(before, side, -width), ...ups[i - 1], color);
    m.point(...add(before, side, width), ...ups[i - 1], color);
    m.point(...add(at, side, width), ...up, color);
    m.point(...add(at, side, -width), ...up, color);
    m.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  });
}

// 有关联的两件事之间：一串发光的小石头，是那一面的颜色
export function stones(m, points, ups, side, { laid, every = 0.17, lift = 0.02, size = 0.034, glow = 1, tint = SIDES[side].color } = {}) {
  const color = [tint, glow];
  let left = every * 0.8;
  for (let i = 1; i < points.length; i++) {
    const long = Math.hypot(...points[i].map((v, q) => v - points[i - 1][q]));
    const known = again(laid, "*", points[i - 1], points[i]);
    for (; left < long; left += every) {
      if (known) continue;
      const t = left / long;
      const p = points[i - 1].map((v, q) => v + (points[i][q] - v) * t);
      const up = unit(ups[i - 1].map((v, q) => v + (ups[i][q] - v) * t));
      const x = unit(cross(up, Math.abs(up[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1]));
      m.frame({ o: p, x, y: cross(up, x), z: up });
const top = m.point(0, 0, lift + 0.012, 0, 0, 1, color);
      for (let k = 0; k < 6; k++) {
        m.point(Math.cos(k * 1.0472) * size, Math.sin(k * 1.0472) * size, lift, Math.cos(k * 1.0472), Math.sin(k * 1.0472), 1.4, color);
        m.index.push(top, top + 1 + k, top + 1 + ((k + 1) % 6));
      }
    }
    left -= long;
  }
}

// 只取一条线的前 grown（0..1）
export function cutAt(points, grown) {
  if (grown >= 1) return points;
  const end = grown * (points.length - 1);
  const k = Math.floor(end);
  const next = points[Math.min(points.length - 1, k + 1)];
  return [...points.slice(0, k + 1), points[k].map((v, i) => v + (next[i] - v) * (end - k))];
}
