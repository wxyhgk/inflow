// 盖房子用的零件：窗、门、树、灯、旗……建筑样式（buildings.js）拿这些来拼。
import { circle, inset, rect, rounded } from "./mesh.js";
import { STYLE } from "./style.js";

export const PAINT = STYLE.paint;

export const pick = (random, list) => list[Math.floor(random() * list.length)];

// 墙上的窗。一半亮着；亮的那些夜里自己发光
export function windows(m, random, foot, z0, floors, { high = 0.34, w = 0.13, h = 0.17, gap = 0.27, lit = STYLE.lit, skip = -1 } = {}) {
  foot.forEach((a, k) => {
    if (k === skip) return;
    const b = foot[(k + 1) % foot.length];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [ux, uy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const [nx, ny] = [uy, -ux];
    const n = Math.max(1, Math.floor((long - 0.1) / gap));
    for (let f = 0; f < floors; f++)
      for (let i = 0; i < n; i++) {
        const at = long / 2 + (i - (n - 1) / 2) * gap;
        const z = z0 + f * high;
        const pane = (grow, out, color) => {
          const [s, t] = [at - w / 2 - grow, at + w / 2 + grow];
          const p = (u, zz) => [a[0] + ux * u + nx * out, a[1] + uy * u + ny * out, zz];
          m.face([p(s, z - grow), p(t, z - grow), p(t, z + h + grow), p(s, z + h + grow)], color, [nx, ny, 0]);
        };
        pane(0.022, 0.006, PAINT.white);
        pane(0, 0.012, random() < lit ? [PAINT.warm, 1] : [0x6fa8d8, 0.12]);
      }
  });
}

// 门开在第 k 条边的正中
export function door(m, foot, color, k = 0, { w = 0.17, h = 0.26 } = {}) {
  const [a, b] = [foot[k], foot[(k + 1) % foot.length]];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const p = (u, z, out) => [mx + ux * u + uy * out, my + uy * u - ux * out, z];
  m.face([p(-w / 2 - 0.02, 0, 0.008), p(w / 2 + 0.02, 0, 0.008), p(w / 2 + 0.02, h + 0.02, 0.008), p(-w / 2 - 0.02, h + 0.02, 0.008)], PAINT.white, [uy, -ux, 0]);
  m.face([p(-w / 2, 0, 0.015), p(w / 2, 0, 0.015), p(w / 2, h, 0.015), p(-w / 2, h, 0.015)], color, [uy, -ux, 0]);
  m.light(...p(0, h + 0.06, 0.1), 0.5);
}

export function tree(m, random, x, y, size = 1, kind = random()) {
  const s = size * (0.8 + random() * 0.4);
  m.post(x, y, 0.028 * s, 0, 0.2 * s, PAINT.trunk, 6);
  const color = pick(random, PAINT.leaf);
  if (kind < 0.35) for (const [z, r] of [[0.13, 0.17], [0.27, 0.13], [0.4, 0.085]]) m.lathe(x, y, [[r * 0.6, z * s], [r * s, z * s], [0, (z + 0.2) * s]], PAINT.pine, { sides: 7 });
  else {
    m.ball(x, y, 0.32 * s, 0.17 * s, color, { rows: 5, sides: 9 });
    if (kind > 0.6) m.ball(x + 0.1 * s, y - 0.05 * s, 0.24 * s, 0.1 * s, color, { rows: 4, sides: 7 });
  }
}

export function lantern(m, x, y, h = 0.34) {
  m.post(x, y, 0.012, 0, h, PAINT.ink, 5);
  m.ball(x, y, h + 0.03, 0.04, [0xffe2a0, 1], { rows: 5, sides: 8 });
  m.light(x, y, h + 0.03, 0.75);
}

export function flag(m, x, y, z, h, color) {
  m.post(x, y, 0.011, z, z + h, PAINT.white, 5);
  const top = z + h;
  m.face([[x, y, top], [x + 0.2, y - 0.02, top - 0.06], [x, y, top - 0.13]], color, [0, -1, 0.3]);
  m.face([[x, y, top], [x, y, top - 0.13], [x + 0.2, y - 0.02, top - 0.06]], color, [0, -1, 0.3]);
}

// 条纹雨棚，伸在第 k 条边外面
export function awning(m, foot, z, color, k = 0, reach = 0.17) {
  const [a, b] = [foot[k], foot[(k + 1) % foot.length]];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const n = 6;
  const p = (t, out, zz) => [a[0] + ux * long * t + uy * out, a[1] + uy * long * t - ux * out, zz];
  for (let i = 0; i < n; i++) m.slab([p(i / n, 0, z), p(i / n, reach, z - 0.09), p((i + 1) / n, reach, z - 0.09), p((i + 1) / n, 0, z)], 0.02, i % 2 ? PAINT.white : color);
}

export function parasol(m, x, y, color) {
  m.post(x, y, 0.01, 0, 0.25, PAINT.white, 5);
  m.lathe(x, y, [[0.12, 0.2], [0.07, 0.255], [0, 0.275]], color, { sides: 8 });
  m.lathe(x, y, [[0.05, 0.09], [0.05, 0.1], [0, 0.1]], PAINT.white, { sides: 8 });
}

export const yard = (m, foot, color, z = 0.025) => m.block(rounded(foot, 0.13), 0, z, color, { bevel: 0.012, foot: false });

export function chimney(m, x, y, z, h = 0.2) {
  m.box(x, y, z, 0.09, 0.09, h, PAINT.brick);
  m.box(x, y, z + h, 0.115, 0.115, 0.03, PAINT.white);
}

export { circle, inset, rect, rounded };
