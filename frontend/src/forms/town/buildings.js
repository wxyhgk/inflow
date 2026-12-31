// 每一类事是什么建筑。名字就是 shared/scenes.json 里的 key；不在这里的（包括 sprout），由 invent.js 现编一栋。
//   (m, foot, random, tint) → 往 m 里画；foot 是地块的四个角（逆时针，第一条边是正面，朝 -y），边长约 1，地面是 z = 0。
// 要换一种建筑风格，换掉这个文件就行。
import { awning, chimney, circle, door, flag, inset, lantern, PAINT as P, parasol, pick, rect, rounded, tree, windows, yard } from "./parts.js";
import { garnish, invent } from "./invent.js";
import { dye, look } from "./vary.js";

const house = (m, foot, r, { floors = 1, wall, roof, shape = r() < 0.55 ? "gable" : "peak", base = 0.5, rise = 0.36, lit = 0.62 }) => {
  const top = base + (floors - 1) * 0.34;
  m.block(rounded(foot, 0.07), 0, top, wall);
  windows(m, r, foot, 0.2, floors, { skip: floors === 1 ? 0 : -1, lit });
  if (shape === "gable") m.gable(foot, top - 0.01, rise, roof, wall, { along: r() < 0.5 ? 1 : 0 });
  else m.peak(rounded(inset(foot, -0.07), 0.1), top - 0.02, rise, roof);
  return top;
};

export const BUILDINGS = {
  // 家人：不大的房子，每扇窗都亮着，烟囱冒着气
  family(m, foot, r, t) {
    yard(m, foot, 0xa5e08f);
    const f = inset(foot, 0.15);
    const top = house(m, f, r, { wall: t.wall, roof: t.roof, shape: "gable", lit: 1 });
    door(m, f, t.roof);
    chimney(m, 0.14, 0.1, top + 0.1, 0.28);
    lantern(m, foot[1][0] * 0.82, foot[1][1] * 0.82, 0.26);
    tree(m, r, foot[3][0] * 0.8, foot[3][1] * 0.8, 0.7, 0.5);
  },
  // 安家：窄窄高高的联排楼
  home(m, foot, r, t) {
    const f = inset(foot, 0.13);
    house(m, f, r, { floors: 3, wall: t.wall, roof: t.roof, shape: "gable", rise: 0.42 });
    door(m, f, t.roof);
  },
  // 读书：一摞书，最上面摊着一本
  read(m, foot, r) {
    yard(m, foot, 0xe9dcff);
    const f = inset(foot, 0.12);
    let z = 0;
    [[P.blue, 0.26], [P.orange, 0.2], [P.green, 0.24], [P.pink, 0.17]].forEach(([color, h], i) => {
      const angle = (r() - 0.5) * 0.34;
      const book = inset(f, i * 0.035).map(([x, y]) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)]);
      m.block(rounded(book, 0.05), z, z + 0.04, color, { foot: !i, bevel: 0.015 });
      m.block(rounded(inset(book, 0.03), 0.03), z + 0.04, z + h - 0.04, P.white, { foot: false, bevel: 0.005 });
      m.block(rounded(book, 0.05), z + h - 0.04, z + h, color, { foot: false, bevel: 0.015 });
      if (i < 3) windows(m, r, inset(book, 0.025), z + 0.075, 1, { w: 0.1, h: h - 0.15, gap: 0.2, lit: 0.8 });
      z += h;
    });
    for (const side of [-1, 1]) m.slab([[0, -0.2, z + 0.03], [side * 0.27, -0.2, z + 0.14], [side * 0.27, 0.2, z + 0.14], [0, 0.2, z + 0.03]], 0.035, [P.white, 0.25]);
    m.light(0, 0, z + 0.2, 0.9);
  },
  // 跑步：跑道、看台、终点的旗
  run(m, foot) {
    yard(m, foot, 0x9be08a);
    const oval = (rx, z, color) => m.block(rounded([[-rx - 0.1, -rx * 0.72], [rx + 0.1, -rx * 0.72], [rx + 0.1, rx * 0.72], [-rx - 0.1, rx * 0.72]], rx * 0.7, 8), 0.02, z, color, { bevel: 0.008, foot: false });
    oval(0.37, 0.045, P.orange);
    oval(0.325, 0.05, P.white);
    oval(0.31, 0.054, 0xff7a4d);
    oval(0.265, 0.058, P.white);
    oval(0.25, 0.062, P.orange);
    oval(0.2, 0.07, 0x63cf7a);
    for (let i = 0; i < 4; i++) m.box(0, 0.33 + i * 0.045, 0.03, 0.66, 0.05, 0.08 + i * 0.075, i % 2 ? P.white : P.blue);
    m.slab([[-0.36, 0.27, 0.6], [0.36, 0.27, 0.6], [0.36, 0.53, 0.54], [-0.36, 0.53, 0.54]], 0.03, P.pink);
    for (const x of [-0.32, 0.32]) {
      m.post(x, 0.5, 0.014, 0, 0.54, P.white, 5);
      flag(m, x, -0.36, 0, 0.42, x < 0 ? P.gold : P.blue);
      m.light(x, 0.3, 0.55, 0.8, 0xfff1c0);
    }
  },
  // 游泳：露天泳池和跳台
  swim(m, foot, r) {
    m.block(rounded(inset(foot, 0.03), 0.16), 0, 0.09, P.white, { bevel: 0.03 });
    const pool = inset(foot, 0.16);
    m.lid(rounded(pool, 0.1), 0.094, 0, [P.water, 0.45]);
    for (const k of [0.33, 0.66]) {
      const [a, b] = [0, 1].map((s) => [0, 1].map((i) => pool[s ? 3 : 0][i] + (pool[s ? 2 : 1][i] - pool[s ? 3 : 0][i]) * k));
      for (let i = 0; i < 6; i++) m.ball(a[0] + ((b[0] - a[0]) * (i + 0.5)) / 6, a[1] + ((b[1] - a[1]) * (i + 0.5)) / 6, 0.105, 0.018, i % 2 ? P.red : P.white, { rows: 3, sides: 6 });
    }
    m.box(0.28, 0.33, 0.09, 0.13, 0.12, 0.5, P.blue);
    m.box(0.22, 0.2, 0.56, 0.1, 0.36, 0.03, P.gold);
    parasol(m, foot[0][0] * 0.78, foot[0][1] * 0.78, P.pink);
    m.light(0, 0, 0.12, 1.1, 0x5fd8ff);
  },
  // 骑行：屋顶立着一只大车轮的车铺
  cycle(m, foot, r, t) {
    const f = inset(foot, 0.13);
    m.block(rounded(f, 0.12), 0, 0.42, t.wall);
    windows(m, r, f, 0.13, 1, { w: 0.18, gap: 0.32, lit: 0.9 });
    awning(m, f, 0.4, P.green);
    const wheel = (radius, thick, color, y) => {
      const n = 24;
      for (let i = 0; i < n; i++) {
        const p = (k, rad) => [Math.cos((k / n) * Math.PI * 2) * rad, y, 0.78 + Math.sin((k / n) * Math.PI * 2) * rad];
        m.slab([p(i, radius - thick), p(i + 1, radius - thick), p(i + 1, radius), p(i, radius)], 0.05, color);
      }
    };
    wheel(0.35, 0.055, P.ink, 0);
    wheel(0.295, 0.025, P.white, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      const [c, s] = [Math.cos(a) * 0.29, Math.sin(a) * 0.29];
      m.slab([[-c - s * 0.03, 0, 0.78 - s + c * 0.03], [-c + s * 0.03, 0, 0.78 - s - c * 0.03], [c + s * 0.03, 0, 0.78 + s - c * 0.03], [c - s * 0.03, 0, 0.78 + s + c * 0.03]], 0.02, P.white);
    }
    m.ball(0, 0, 0.78, 0.06, P.orange);
  },
  // 滑雪：一直斜到地的木屋，顶上是雪
  ski(m, foot, r) {
    yard(m, foot, 0xf4fbff, 0.05);
    const f = inset(foot, 0.16);
    m.gable(f, 0.05, 0.92, P.white, P.wood, { along: 0, over: 0.1, thick: 0.08 });
    m.box(0, -0.31, 0.05, 0.2, 0.05, 0.26, [P.warm, 1]);
    m.box(0, -0.3, 0.42, 0.13, 0.05, 0.13, [P.warm, 1]);
    m.light(0, -0.42, 0.25, 0.8);
    tree(m, r, -0.38, -0.3, 1, 0.1);
    tree(m, r, 0.38, 0.33, 1.2, 0.1);
    for (const [x, c] of [[0.3, P.red], [0.35, P.blue]]) m.box(x, -0.36, 0.05, 0.028, 0.02, 0.32, c);
  },
  // 跳伞：一只快要飞起来的热气球
  skydive(m, foot, r, t) {
    yard(m, foot, 0xb7ec9c);
    m.lathe(0, 0, [[0.33, 0.03], [0.33, 0.05], [0, 0.05]], P.white, { sides: 24 });
    m.lathe(0, 0, [[0.27, 0.052], [0, 0.053]], P.pink, { sides: 24 });
    m.box(0, 0, 0.17, 0.17, 0.17, 0.15, P.wood);
    const colors = [t.roof, P.white, P.gold, P.white];
    const profile = [[0.1, 0.5], [0.2, 0.62], [0.33, 0.82], [0.37, 1.02], [0.32, 1.22], [0.19, 1.35], [0, 1.39]];
    for (let i = 0; i < 12; i++) m.lathe(0, 0, profile, [colors[i % 4], 0.35], { sides: 2, soft: true, from: (i / 12) * Math.PI * 2, turn: Math.PI / 6 });
    for (const [x, y] of [[-0.075, -0.075], [0.075, -0.075], [0.075, 0.075], [-0.075, 0.075]]) m.post(x, y, 0.007, 0.3, 0.53, P.ink, 4);
    m.light(0, 0, 0.55, 1.1, 0xffa04b);
  },
  // 爬山：一座小雪山，山顶插着旗
  hike(m, foot, r) {
    yard(m, foot, 0x9be08a);
    const hill = (x, y, radius, height) => {
      const n = 9;
      const wob = Array.from({ length: n }, () => 0.84 + r() * 0.3);
      const ring = (k, z) => wob.map((w, i) => [x + Math.cos((i / n) * Math.PI * 2) * radius * k * w, y + Math.sin((i / n) * Math.PI * 2) * radius * k * w, z]);
      const levels = [[ring(1, 0.02), 0x7c86a8], [ring(0.62, height * 0.42), 0x8e98ba], [ring(0.34, height * 0.72), 0xf6fbff]];
      levels.forEach(([low, color], l) => {
        const high = levels[l + 1]?.[0];
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          m.face(high ? [low[i], low[j], high[j], high[i]] : [low[i], low[j], [x, y, height]], color);
        }
      });
    };
    hill(0.03, 0.06, 0.45, 0.98);
    hill(-0.27, -0.2, 0.22, 0.42);
    flag(m, 0.03, 0.06, 0.94, 0.28, P.red);
    tree(m, r, 0.34, -0.36, 0.9, 0.1);
    tree(m, r, 0.16, -0.4, 0.7, 0.1);
  },
  // 旅行：指路的塔楼，顶上停着小飞机
  trip(m, foot, r, t) {
    const f = inset(foot, 0.13);
    m.block(rounded(f, 0.14), 0, 0.3, P.white);
    windows(m, r, f, 0.09, 1, { w: 0.2, h: 0.13, gap: 0.27, lit: 1 });
    m.lathe(0.08, 0.08, [[0.13, 0.3], [0.1, 0.95], [0.21, 1.02]], t.wall, { sides: 16 });
    m.lathe(0.08, 0.08, [[0.21, 1.02], [0.25, 1.17]], [P.glass, 0.9], { sides: 16 });
    m.lathe(0.08, 0.08, [[0.28, 1.17], [0.28, 1.21], [0.1, 1.28], [0, 1.28]], t.roof, { sides: 16 });
    m.post(0.08, 0.08, 0.01, 1.28, 1.44, P.red, 5);
    m.light(0.08, 0.08, 1.46, 0.6, 0xff6a5a);
    m.box(-0.2, -0.17, 0.4, 0.09, 0.36, 0.08, P.white);
    m.box(-0.2, -0.19, 0.43, 0.42, 0.1, 0.02, P.orange);
    m.box(-0.2, -0.01, 0.43, 0.16, 0.06, 0.02, P.orange);
    m.box(-0.2, -0.01, 0.45, 0.02, 0.07, 0.11, P.orange);
    m.box(-0.2, -0.17, 0.3, 0.03, 0.03, 0.11, P.ink);
  },
  // 古城：三层的塔
  city(m, foot, r) {
    yard(m, foot, 0xf3e2c4, 0.06);
    let z = 0.06;
    [0.33, 0.26, 0.19].forEach((w, i) => {
      const body = rect(0, 0, w * 1.7, w * 1.7, 0.03);
      const box = [[-w * 0.85, -w * 0.85], [w * 0.85, -w * 0.85], [w * 0.85, w * 0.85], [-w * 0.85, w * 0.85]];
      m.block(body, z, z + 0.27, 0xd9483b);
      windows(m, r, box, z + 0.07, 1, { w: 0.09, h: 0.13, gap: 0.16, lit: 1 });
      z += 0.25;
      // 飞檐：四角往上翘
      const [out, up] = [w * 1.28, 0.05];
      for (let k = 0; k < 4; k++) {
        const turn = (x, y) => [[x, y], [-y, x], [-x, -y], [y, -x]][k];
        const p = (x, y, zz) => [...turn(x, y), zz];
        const top = w * 0.72;
        m.slab([p(-out, -out, z + up + 0.03), p(0, -out * 0.93, z), p(0, -top, z + 0.14), p(-top, -top, z + 0.14)], 0.03, 0x2d6f73);
        m.slab([p(0, -out * 0.93, z), p(out, -out, z + up + 0.03), p(top, -top, z + 0.14), p(0, -top, z + 0.14)], 0.03, 0x2d6f73);
      }
      z += 0.1;
    });
    m.peak(rect(0, 0, 0.28, 0.28, 0.02), z, 0.16, 0x2d6f73, { eave: 0.01 });
    m.post(0, 0, 0.018, z + 0.14, z + 0.34, P.gold, 6);
    m.ball(0, 0, z + 0.27, 0.035, [P.gold, 0.6]);
    m.light(0, -0.3, 0.3, 1);
  },
  // 看海：红白条的灯塔
  sea(m, foot, r) {
    yard(m, foot, 0xffe7ae);
    for (let i = 0; i < 5; i++) {
      const w = (k) => 0.2 - k * 0.019;
      m.lathe(0, 0, [[w(i), 0.02 + i * 0.2], [w(i + 1), 0.22 + i * 0.2]], i % 2 ? P.white : P.red, { sides: 20 });
    }
    m.lathe(0, 0, [[0.1, 1.02], [0.17, 1.03], [0.17, 1.07], [0.09, 1.07]], P.white, { sides: 20 });
    m.lathe(0, 0, [[0.085, 1.07], [0.085, 1.22]], [0xffeaa0, 1], { sides: 14 });
    m.lathe(0, 0, [[0.13, 1.21], [0, 1.36]], P.red, { sides: 16 });
    m.light(0, 0, 1.15, 2.2, 0xffe08a);
    for (let i = 0; i < 6; i++) m.ball(-0.35 + r() * 0.7, -0.32 - r() * 0.1, 0.03, 0.05 + r() * 0.05, P.stone, { rows: 4, sides: 7, flat: 0.7 });
    m.block(rect(0.3, 0.2, 0.26, 0.3), 0, 0.24, P.white);
    m.gable([[0.17, 0.05], [0.43, 0.05], [0.43, 0.35], [0.17, 0.35]], 0.23, 0.15, P.blue, P.white);
  },
  // 看星星：天文台
  stars(m, foot, r) {
    yard(m, foot, 0xbfe6a0);
    m.lathe(0, 0, [[0.34, 0.02], [0.34, 0.44], [0.37, 0.46], [0.37, 0.52], [0.3, 0.52]], P.white, { sides: 28 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const p = (d, z) => [Math.cos(a + d) * 0.346, Math.sin(a + d) * 0.346, z];
      m.face([p(-0.15, 0.17), p(0.15, 0.17), p(0.15, 0.33), p(-0.15, 0.33)], [P.warm, 1], [Math.cos(a), Math.sin(a), 0]);
    }
    const dome = Array.from({ length: 8 }, (_, i) => [Math.cos((i / 7) * (Math.PI / 2)) * 0.34, 0.52 + Math.sin((i / 7) * (Math.PI / 2)) * 0.34]);
    m.lathe(0, 0, dome, 0x6c7bea, { sides: 24, soft: true, from: -Math.PI / 2 + 0.24, turn: Math.PI * 2 - 0.48 });
    m.lathe(0, 0, dome.map(([a, z]) => [a * 0.93, z]), [0x2b2f6a, 0.2], { sides: 5, soft: true, from: -Math.PI / 2 - 0.24, turn: 0.48 });
    const [y, z] = [-0.24, 0.76];
    for (let i = 0; i < 6; i++) m.ball(0, y + 0.12 - i * 0.055, z - 0.05 + i * 0.05, 0.055 + (i === 5 ? 0.012 : 0), i === 5 ? P.gold : P.white, { rows: 5, sides: 9 });
    m.light(0, -0.4, 0.95, 0.7, 0xaec4ff);
  },
  // 露营：两顶帐篷和一堆火
  camp(m, foot, r) {
    yard(m, foot, 0x8fd987);
    const tent = (x, y, s, color) => {
      const [w, d, h] = [0.24 * s, 0.25 * s, 0.36 * s];
      m.slab([[x - w, y - d, 0.02], [x - w, y + d, 0.02], [x, y + d, h], [x, y - d, h]], 0.018, color);
      m.slab([[x + w, y + d, 0.02], [x + w, y - d, 0.02], [x, y - d, h], [x, y + d, h]], 0.018, color);
      m.face([[x - w * 0.92, y - d * 0.9, 0.02], [x + w * 0.92, y - d * 0.9, 0.02], [x, y - d * 0.9, h * 0.95]], [0xffdf9a, 1], [0, -1, 0]);
      m.face([[x - w * 0.92, y + d * 0.9, 0.02], [x + w * 0.92, y + d * 0.9, 0.02], [x, y + d * 0.9, h * 0.95]], color, [0, 1, 0]);
    };
    tent(-0.17, 0.14, 1.15, P.orange);
    tent(0.24, 0.2, 0.85, P.blue);
    for (let i = 0; i < 7; i++) m.ball(0.08 + Math.cos(i * 0.9) * 0.09, -0.27 + Math.sin(i * 0.9) * 0.09, 0.03, 0.026, P.stone, { rows: 3, sides: 6 });
    m.lathe(0.08, -0.27, [[0.05, 0.02], [0.06, 0.07], [0, 0.2]], [P.orange, 1], { sides: 7 });
    m.lathe(0.08, -0.27, [[0.03, 0.03], [0, 0.14]], [P.gold, 1], { sides: 6 });
    m.light(0.08, -0.27, 0.12, 1.3, 0xff9a45);
    tree(m, r, -0.38, -0.33, 1, 0.1);
    tree(m, r, 0.4, -0.12, 1.1, 0.1);
  },
  // 朋友：街角的咖啡馆，外面支着伞
  friend(m, foot, r, t) {
    yard(m, foot, 0xffe3c2);
    const f = inset(foot, 0.1).map(([x, y], k) => [x, k < 2 ? y + 0.24 : y]);
    m.block(rounded(f, 0.1), 0, 0.72, t.wall);
    windows(m, r, f, 0.44, 1, { lit: 0.8 });
    windows(m, r, f, 0.1, 1, { w: 0.2, h: 0.18, gap: 0.3, lit: 1 });
    awning(m, f, 0.4, P.red);
    m.block(rounded(inset(f, -0.03), 0.12), 0.72, 0.78, P.white, { foot: false });
    for (const [x, c] of [[-0.27, P.gold], [0.03, P.blue], [0.31, P.pink]]) parasol(m, x, -0.32, c);
    m.light(0, -0.3, 0.3, 1.2);
  },
  // 恋爱：小教堂，尖顶上一颗心
  love(m, foot, r) {
    yard(m, foot, 0xffd0dc);
    const f = [[-0.2, -0.16], [0.2, -0.16], [0.2, 0.37], [-0.2, 0.37]];
    m.block(rounded(f, 0.04), 0, 0.42, P.white);
    windows(m, r, f, 0.15, 1, { lit: 1, w: 0.1, h: 0.2, gap: 0.22, skip: 0 });
    m.gable(f, 0.41, 0.26, P.pink, P.white, { along: 0 });
    m.block(rect(0, -0.24, 0.24, 0.24, 0.03), 0, 0.72, P.white);
    door(m, [[-0.12, -0.36], [0.12, -0.36], [0.12, -0.12], [-0.12, -0.12]], P.pink);
    m.peak(rect(0, -0.24, 0.31, 0.31, 0.03), 0.7, 0.36, P.pink);
    // 心：两个圆加一个尖
    for (const x of [-0.05, 0.05]) m.ball(x, -0.24, 1.25, 0.072, [0xff4f79, 0.8], { rows: 6, sides: 10 });
    m.lathe(0, -0.24, [[0, 1.09], [0.112, 1.225]], [0xff4f79, 0.8], { sides: 12 });
    m.light(0, -0.24, 1.23, 0.8, 0xff6f95);
    for (const x of [-0.36, 0.36]) m.ball(x, -0.3, 0.09, 0.09, P.leaf[3], { rows: 5, sides: 9 });
  },
  // 宠物：长着耳朵的小房子
  pet(m, foot, r, t) {
    yard(m, foot, 0xa5e08f);
    const f = [[-0.29, -0.2], [0.29, -0.2], [0.29, 0.32], [-0.29, 0.32]];
    m.block(rounded(f, 0.16, 6), 0, 0.56, t.wall, { bevel: 0.13 });
    for (const x of [-0.18, 0.18]) {
      m.lathe(x, 0.02, [[0.11, 0.5], [0, 0.78]], t.wall, { sides: 10 });
      m.lathe(x, -0.04, [[0.06, 0.52], [0, 0.7]], P.pink, { sides: 8 });
      m.ball(x * 0.72, -0.2, 0.36, 0.04, [P.ink, 0], { rows: 5, sides: 8 });
    }
    m.ball(0, -0.205, 0.28, 0.034, P.pink, { rows: 4, sides: 8 });
    m.face([[-0.1, -0.206, 0.02], [0.1, -0.206, 0.02], [0.1, -0.206, 0.17], [0.05, -0.206, 0.22], [-0.05, -0.206, 0.22], [-0.1, -0.206, 0.17]], [P.warm, 1], [0, -1, 0]);
    m.light(0, -0.32, 0.15, 0.8);
    m.lathe(0.33, -0.34, [[0.07, 0.02], [0.055, 0.06], [0, 0.05]], P.blue, { sides: 12 });
    m.ball(-0.33, -0.32, 0.06, 0.045, P.red, { rows: 5, sides: 8 });
  },
  // 生日：三层蛋糕，蜡烛点着
  birthday(m, foot, r) {
    yard(m, foot, 0xffe0ec);
    let z = 0.02;
    [[0.4, P.pink], [0.3, P.white], [0.2, P.gold]].forEach(([w, color], i) => {
      m.block(circle(0, 0, w, 26), z, z + 0.25, color, { bevel: 0.05, foot: !i });
      const n = 14 - i * 3;
      for (let k = 0; k < n; k++) m.ball(Math.cos((k / n) * 6.283) * w * 0.98, Math.sin((k / n) * 6.283) * w * 0.98, z + 0.23, 0.036, i === 1 ? P.pink : P.white, { rows: 4, sides: 7 });
      z += 0.25;
    });
    for (let k = 0; k < 5; k++) {
      const [x, y] = [Math.cos(k * 1.2566) * 0.11, Math.sin(k * 1.2566) * 0.11];
      m.post(x, y, 0.016, z, z + 0.16, [P.blue, P.red, P.green, P.white, P.orange][k], 6);
      m.ball(x, y, z + 0.2, 0.024, [0xffd36a, 1], { rows: 4, sides: 6, flat: 1.5 });
    }
    m.light(0, 0, z + 0.2, 1.2, 0xffc060);
  },
  // 写作：一支立着的铅笔
  write(m, foot, r) {
    yard(m, foot, 0xfff1c9);
    const pen = circle(0, 0, 0.25, 6).map(([x, y, a, b]) => [x, y, a, b]);
    m.block(pen, 0, 0.16, P.pink, { bevel: 0.03 });
    m.block(circle(0, 0, 0.262, 18), 0.15, 0.24, P.stone, { foot: false, bevel: 0.01 });
    const f = pen.map(([x, y]) => [x, y]);
    f.forEach((a, k) => {
      const b = f[(k + 1) % 6];
      m.face([[...a, 0.24], [...b, 0.24], [...b, 0.96], [...a, 0.96]], k % 2 ? P.gold : 0xffd85a);
    });
    windows(m, r, f, 0.34, 2, { w: 0.09, h: 0.14, gap: 0.3, high: 0.3, lit: 0.8 });
    m.lathe(0, 0, [[0.25, 0.96], [0.085, 1.24]], 0xffdfb0, { sides: 12 });
    m.lathe(0, 0, [[0.085, 1.24], [0, 1.38]], P.ink, { sides: 12 });
    m.light(0, -0.32, 0.3, 0.8);
  },
  // 乐器：钢琴键的音乐厅
  music(m, foot, r) {
    yard(m, foot, 0xd9ccff);
    const n = 11;
    const [from, turn] = [-Math.PI * 0.98, Math.PI * 0.96];
    m.block(circle(0, 0.05, 0.34, 28), 0, 0.62, 0x7c5cf0, { bevel: 0.05 });
    for (let i = 0; i < n; i++) {
      const [a, b] = [from + (turn * (i + 0.06)) / n, from + (turn * (i + 0.94)) / n];
      const p = (t, rad, z) => [Math.cos(t) * rad, 0.05 + Math.sin(t) * rad, z];
      m.face([p(a, 0.375, 0.06), p(b, 0.375, 0.06), p(b, 0.375, 0.5), p(a, 0.375, 0.5)], [P.white, 0.55]);
      m.face([p(a, 0.375, 0.5), p(b, 0.375, 0.5), p(b, 0.335, 0.52), p(a, 0.335, 0.52)], P.white);
      if (![2, 6, 9].includes(i) && i < n - 1) {
        const c = from + (turn * (i + 1)) / n;
        m.face([p(c - 0.055, 0.395, 0.24), p(c + 0.055, 0.395, 0.24), p(c + 0.055, 0.395, 0.52), p(c - 0.055, 0.395, 0.52)], P.ink);
      }
    }
    m.ball(0.02, 0.05, 0.72, 0.085, P.gold, { flat: 0.8 });
    m.post(0.095, 0.05, 0.016, 0.72, 1.08, P.gold, 6);
    m.slab([[0.095, 0.03, 1.08], [0.095, 0.07, 1.08], [0.23, 0.07, 0.96], [0.23, 0.03, 0.96]], 0.05, P.gold);
    m.light(0, -0.4, 0.3, 1.1, 0xd0b8ff);
  },
  // 画画：调色盘屋顶的画室
  paint(m, foot, r) {
    const f = inset(foot, 0.14);
    m.block(rounded(f, 0.09), 0, 0.5, P.white);
    windows(m, r, f, 0.14, 1, { w: 0.2, h: 0.24, gap: 0.33, lit: 0.9 });
    m.block(rounded(inset(foot, 0.03), 0.3, 8), 0.5, 0.57, P.wood, { foot: false, bevel: 0.03 });
    [P.red, P.gold, P.green, P.blue, P.pink, P.orange].forEach((c, i) => {
      const a = 0.4 + i * 0.86;
      m.ball(Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.57, 0.085, c, { flat: 0.55 });
    });
    m.post(0.02, 0.02, 0.022, 0.5, 1.02, P.gold, 7);
    m.lathe(0.02, 0.02, [[0.03, 1.02], [0.055, 1.1], [0, 1.24]], P.red, { sides: 9 });
    m.light(0, -0.4, 0.3, 0.8);
  },
  // 学习：带钟楼的学校
  study(m, foot, r, t) {
    const f = inset(foot, 0.12);
    house(m, f, r, { floors: 2, wall: t.wall, roof: t.roof, shape: "peak", rise: 0.24 });
    m.block(rect(0, -0.22, 0.25, 0.25, 0.03), 0, 1.02, P.white);
    m.peak(rect(0, -0.22, 0.33, 0.33, 0.03), 1, 0.28, t.roof);
    door(m, [[-0.12, -0.345], [0.12, -0.345], [0.12, 0], [-0.12, 0]], P.blue);
    m.face(circle(0, 0, 0.08, 16).map(([x, z]) => [x, -0.352, 0.84 + z]), [0xfff4cf, 1], [0, -1, 0]);
    m.box(0, -0.355, 0.84, 0.012, 0.008, 0.055, P.ink);
    m.box(0.02, -0.355, 0.835, 0.045, 0.008, 0.012, P.ink);
    flag(m, 0, -0.22, 1.28, 0.24, P.red);
  },
  // 工作：玻璃高楼，加班的灯
  work(m, foot, r, t) {
    const f = inset(foot, 0.17);
    const floors = 5 + Math.floor(r() * 3);
    m.block(rounded(inset(foot, 0.06), 0.1), 0, 0.1, P.stone);
    m.block(rounded(f, 0.1), 0.1, 0.2 + floors * 0.2, 0x5b9df0);
    windows(m, r, f, 0.22, floors, { w: 0.15, h: 0.1, gap: 0.2, high: 0.2, lit: 0.55 });
    const top = 0.2 + floors * 0.2;
    m.block(rounded(inset(f, 0.1), 0.06), top, top + 0.1, P.white, { foot: false });
    m.post(0.05, 0.05, 0.012, top + 0.1, top + 0.42, P.red, 5);
    m.light(0.05, 0.05, top + 0.44, 0.5, 0xff6a5a);
  },
  // 做饭：戴着厨师帽的小馆子
  cook(m, foot, r, t) {
    const f = inset(foot, 0.13);
    m.block(rounded(f, 0.12), 0, 0.44, t.wall);
    windows(m, r, f, 0.13, 1, { w: 0.18, gap: 0.3, lit: 1, skip: 0 });
    door(m, f, P.orange);
    awning(m, f, 0.42, P.orange);
    m.lathe(0, 0.02, [[0.23, 0.42], [0.22, 0.66]], P.white, { sides: 22 });
    for (let i = 0; i < 6; i++) m.ball(Math.cos(i * 1.047) * 0.16, 0.02 + Math.sin(i * 1.047) * 0.16, 0.75, 0.14, P.white, { rows: 6, sides: 10 });
    m.ball(0, 0.02, 0.83, 0.15, P.white, { rows: 6, sides: 10 });
    m.light(0, -0.42, 0.28, 0.9);
  },
  // 种花：玻璃花房
  plant(m, foot, r) {
    yard(m, foot, 0x9be08a);
    const f = [[-0.24, -0.1], [0.24, -0.1], [0.24, 0.34], [-0.24, 0.34]];
    m.block(rounded(f, 0.03), 0, 0.09, P.white);
    m.block(rounded(inset(f, 0.02), 0.03), 0.09, 0.38, [0xb8f0dc, 0.55], { foot: false });
    m.gable(f, 0.37, 0.22, [0xd2f7ea, 0.4], [0xb8f0dc, 0.55], { along: 1, over: 0.02, thick: 0.03 });
    for (let i = 0; i < 5; i++) m.box(-0.24 + i * 0.12, -0.105, 0.09, 0.018, 0.02, 0.3, P.white);
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < 6; i++) {
        const [x, y] = [-0.35 + i * 0.14, -0.24 - row * 0.12];
        m.post(x, y, 0.007, 0.02, 0.1, P.green, 4);
        m.ball(x, y, 0.12, 0.042, pick(r, [P.pink, P.gold, P.red, P.white, 0xb48cff]), { rows: 4, sides: 7, flat: 0.7 });
      }
    m.light(0, 0.1, 0.35, 1.1, 0xc6ffd8);
  },
  // 养好身体：水边的亭子
  health(m, foot, r) {
    yard(m, foot, 0x9be08a);
    m.lid(circle(0.15, -0.2, 0.21, 20), 0.032, 0, [P.water, 0.3]);
    m.lathe(-0.12, 0.14, [[0.27, 0.02], [0.27, 0.07], [0, 0.07]], P.white, { sides: 6 });
    for (let i = 0; i < 6; i++) m.post(-0.12 + Math.cos(i * 1.047) * 0.21, 0.14 + Math.sin(i * 1.047) * 0.21, 0.016, 0.07, 0.42, P.red, 6);
    m.lathe(-0.12, 0.14, [[0.31, 0.4], [0.3, 0.44], [0.13, 0.55], [0, 0.68]], P.green, { sides: 6 });
    m.ball(-0.12, 0.14, 0.7, 0.035, P.gold);
    m.light(-0.12, 0.14, 0.34, 1);
    tree(m, r, 0.33, 0.28, 1.2, 0.7);
    tree(m, r, -0.38, -0.3, 0.9, 0.5);
    for (let i = 0; i < 3; i++) m.lathe(0.08 + i * 0.08, -0.24 + (i % 2) * 0.09, [[0.035, 0.036], [0, 0.04]], i === 1 ? P.pink : P.green, { sides: 9 });
  },
  // 拍照：一台相机
  photo(m, foot, r, t) {
    yard(m, foot, 0xcfe9ff);
    const f = [[-0.37, -0.16], [0.37, -0.16], [0.37, 0.22], [-0.37, 0.22]];
    m.block(rounded(f, 0.08), 0.02, 0.62, t.roof, { bevel: 0.05 });
    m.block(rounded(inset(f, -0.006), 0.08), 0.14, 0.22, P.ink, { foot: false, bevel: 0.004 });
    m.box(0, 0.02, 0.6, 0.28, 0.26, 0.12, P.white);
    m.lathe(0.25, 0.03, [[0.055, 0.6], [0.055, 0.68], [0, 0.68]], P.red, { sides: 12 });
    // 镜头朝着正面
    const ring = (radius, y0, y1, color, close) => {
      const n = 24;
      for (let i = 0; i < n; i++) {
        const [a, b] = [(i / n) * 6.283, ((i + 1) / n) * 6.283];
        const p = (q, y) => [Math.cos(q) * radius, y, 0.33 + Math.sin(q) * radius];
        m.face([p(a, y0), p(b, y0), p(b, y1), p(a, y1)], color, [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)]);
      }
      if (close) m.face(circle(0, 0, radius, n).map(([x, z]) => [x, y1, 0.33 + z]), close, [0, -1, 0]);
    };
    ring(0.21, -0.16, -0.27, P.white, P.white);
    ring(0.17, -0.27, -0.33, P.ink, [0x2b4a7a, 0.3]);
    m.face(circle(-0.04, 0.05, 0.05, 12).map(([x, z]) => [x, -0.336, 0.33 + z]), [0xdff4ff, 1], [0, -1, 0]);
    m.box(-0.26, -0.165, 0.49, 0.12, 0.02, 0.08, [P.warm, 1]);
    m.light(0, -0.42, 0.33, 0.9);
  },
  // 坐火车：站台和一节车厢
  train(m, foot, r) {
    yard(m, foot, 0xe6ddd0);
    for (let i = 0; i < 8; i++) m.box(-0.42 + i * 0.12, -0.22, 0.02, 0.04, 0.3, 0.02, P.wood);
    for (const y of [-0.31, -0.13]) m.box(0, y, 0.035, 0.94, 0.02, 0.02, P.ink);
    m.block(rect(0.02, -0.22, 0.76, 0.24, 0.09), 0.09, 0.4, P.green, { bevel: 0.07, foot: false });
    m.block(rect(0.02, -0.22, 0.765, 0.246, 0.09), 0.15, 0.19, P.gold, { foot: false, bevel: 0.004 });
    for (let i = 0; i < 5; i++) for (const y of [-0.343, -0.097]) m.box(-0.25 + i * 0.135, y, 0.22, 0.09, 0.012, 0.1, [P.warm, 1]);
    m.box(0, 0.22, 0, 0.86, 0.34, 0.1, P.white);
    m.box(0.1, 0.26, 0.1, 0.42, 0.22, 0.3, 0xffb68c);
    m.box(0.1, 0.15, 0.17, 0.3, 0.012, 0.14, [P.warm, 1]);
    for (const x of [-0.36, 0.38]) m.post(x, 0.12, 0.014, 0.1, 0.52, P.white, 6);
    m.gable([[-0.43, 0.06], [0.43, 0.06], [0.43, 0.42], [-0.43, 0.42]], 0.5, 0.14, P.red, P.white, { along: 1, over: 0.02 });
    m.light(0, 0.02, 0.36, 1.2);
  },
};

// 遗憾：还空着的地基，亮着一盏小灯，等着
export function foundation(m, foot, r) {
  yard(m, foot, 0xe9d9bd);
  const f = inset(foot, 0.17);
  m.block(rounded(f, 0.05), 0.02, 0.07, P.stone, { foot: false, bevel: 0.015 });
  m.lid(rounded(inset(f, 0.09), 0.04), 0.072, 0, 0xc9a880);
  f.forEach(([x, y], k) => {
    m.box(x * 0.93, y * 0.93, 0.05, 0.07, 0.07, [0.2, 0.1, 0.27, 0.13][k], P.white);
  });
  for (let i = 0; i < 3; i++) m.box(-0.28 + i * 0.02, 0.02 + i * 0.05, 0.07 + i * 0.045, 0.2, 0.09, 0.045, 0xe07a5f);
  lantern(m, 0, -0.03, 0.4);
  m.light(0, -0.03, 0.43, 0.9);
}

// frame 是地块的位置和朝向；画完以后 m 里就是这件事自己的那一栋
export function build(m, item, foot, random, frame) {
  if (item.done === false) {
    m.frame(frame);
    return foundation(m, foot, random);
  }
  const { hue, tall, flip } = look(random);
  const tint = { wall: pick(random, P.walls), roof: pick(random, P.roofs) };
  // 左右翻过来：x 轴反向，四个角也换个次序，正面还是正面
  m.frame({ ...frame, x: flip ? frame.x.map((k) => -k) : frame.x, tall });
  const lot = flip ? [1, 0, 3, 2].map((k) => [-foot[k][0], foot[k][1]]) : foot;
  const known = BUILDINGS[item.key];
  if (known) {
    m.dye = dye(hue);
    known(m, lot, random, tint);
    garnish(m, lot, random);
    m.dye = null;
  } else invent(m, lot, random, tint);
}
