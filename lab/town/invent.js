import { awning, circle, door, flag, inset, lantern, PAINT as P, parasol, pick, rounded, tree, windows, yard } from "./parts.js";

// 认不出是哪一类的事，现编一栋：平面 → 一层层往上摞 → 屋顶 → 点缀。形状文法，每一步都由这件事自己的随机数决定。
const poly = (n, r, turn = Math.PI / 4) => Array.from({ length: n }, (_, i) => [Math.cos(turn + (i / n) * Math.PI * 2) * r, Math.sin(turn + (i / n) * Math.PI * 2) * r]);
const facing = (n) => -Math.PI / 2 - Math.PI / n; // 让第一条边朝着正面

const PANES = [
  { w: 0.13, h: 0.17, gap: 0.25 },
  { w: 0.09, h: 0.21, gap: 0.17 },
  { w: 0.22, h: 0.12, gap: 0.3 },
];

const ROOFS = {
  peak(m, n, r, z, color) {
    m.peak(rounded(poly(n, r + 0.07, facing(n)), 0.06), z - 0.02, 0.24 + r * 0.5, color);
    m.ball(0, 0, z + 0.24 + r * 0.5, 0.03, P.gold, { rows: 5, sides: 8 });
  },
  dome(m, n, r, z, color) {
    const w = r * 0.9;
    m.lathe(0, 0, [[w + 0.05, z], [w + 0.05, z + 0.04], [w, z + 0.04]], P.white, { sides: 22 });
    m.lathe(0, 0, Array.from({ length: 8 }, (_, i) => [Math.cos((i / 7) * 1.571) * w, z + 0.04 + Math.sin((i / 7) * 1.571) * w]), color, { sides: 22, soft: true });
    m.post(0, 0, 0.014, z + w, z + w + 0.2, P.gold, 6);
    m.ball(0, 0, z + w + 0.2, 0.032, [P.gold, 0.7], { rows: 5, sides: 8 });
  },
  onion(m, n, r, z, color) {
    const w = r * 0.86;
    m.lathe(0, 0, [[w * 0.7, 0], [w, 0.12], [w * 1.04, 0.24], [w * 0.8, 0.38], [w * 0.36, 0.52], [w * 0.1, 0.64], [0, 0.76]].map(([a, h]) => [a, z + h * (0.6 + w)]), color, { sides: 22, soft: true });
  },
  terrace(m, n, r, z, color, random) {
    m.block(rounded(poly(n, r + 0.035, facing(n)), 0.05), z - 0.01, z + 0.05, color, { foot: false, bevel: 0.015 });
    m.lid(rounded(poly(n, r - 0.03, facing(n)), 0.04), z + 0.052, 0, 0x9be08a);
    parasolAt(m, r * 0.32, -r * 0.3, z + 0.05, pick(random, [P.red, P.gold, P.blue]));
    for (let i = 0; i < 3; i++) m.ball(-r * 0.35 + i * r * 0.28, r * 0.35, z + 0.12, 0.075, pick(random, P.leaf), { rows: 5, sides: 8 });
  },
  crown(m, n, r, z, color) {
    m.block(rounded(poly(n, r + 0.03, facing(n)), 0.05), z - 0.01, z + 0.06, color, { foot: false, bevel: 0.015 });
    for (let i = 0; i < 8; i++) {
      const [x, y] = [Math.cos(i * 0.7854) * r * 0.8, Math.sin(i * 0.7854) * r * 0.8];
      m.lathe(x, y, [[0.05, z + 0.05], [0, z + 0.25]], color, { sides: 7 });
      m.ball(x, y, z + 0.27, 0.026, [P.gold, 0.8], { rows: 4, sides: 6 });
    }
  },
  flower(m, n, r, z, color) {
    for (let i = 0; i < 7; i++) m.ball(Math.cos(i * 0.8976) * r * 0.66, Math.sin(i * 0.8976) * r * 0.66, z + 0.05, r * 0.46, color, { rows: 6, sides: 10, flat: 0.55 });
    m.ball(0, 0, z + 0.12, r * 0.42, [P.gold, 0.35], { rows: 6, sides: 12, flat: 0.8 });
  },
  lamp(m, n, r, z, color) {
    m.lathe(0, 0, [[r * 0.72, z], [r * 0.72, z + 0.05], [r * 0.6, z + 0.05]], color, { sides: 18 });
    // 一盏走马灯：亮着的灯身，六根柱子，宽檐的顶
    m.lathe(0, 0, [[r * 0.5, z + 0.05], [r * 0.5, z + 0.36]], [0xffd25e, 0.9], { sides: 12 });
    for (let i = 0; i < 6; i++) m.post(Math.cos(i * 1.0472) * r * 0.56, Math.sin(i * 1.0472) * r * 0.56, 0.016, z + 0.05, z + 0.38, P.white, 5);
    m.lathe(0, 0, [[r * 0.98, z + 0.35], [r * 0.9, z + 0.41], [r * 0.3, z + 0.56], [0, z + 0.62]], color, { sides: 18 });
    m.ball(0, 0, z + 0.64, 0.035, P.gold, { rows: 5, sides: 8 });
    m.light(0, 0, z + r * 0.7, 1.2);
  },
};

const parasolAt = (m, x, y, z, color) => {
  m.post(x, y, 0.009, z, z + 0.2, P.white, 5);
  m.lathe(x, y, [[0.11, z + 0.16], [0.06, z + 0.21], [0, z + 0.23]], color, { sides: 8 });
};

export function invent(m, foot, random, tint) {
  const accent = pick(random, [P.red, P.orange, P.gold, P.green, P.blue, P.pink]);
  yard(m, foot, pick(random, [0x9be08a, 0xffe3c2, 0xe9dcff, 0xcfe9ff, 0xffe0ec, 0xfff1c9]));
  const n = pick(random, [4, 4, 5, 6, 8]);
  const tiers = 1 + Math.floor(random() * 3.4);
  const pane = pick(random, PANES);
  const roof = pick(random, Object.keys(ROOFS));
  const shrink = 0.72 + random() * 0.22;
  const candy = random() < 0.4; // 一层一个颜色
  let r = (n === 4 ? 0.46 : 0.38) * (tiers === 1 ? 1.04 : 1);
  let z = 0.02;
  for (let i = 0; i < tiers; i++) {
    const shape = poly(n, r, facing(n));
    const high = i ? 0.28 : 0.4;
    const wall = candy ? P.walls[(P.walls.indexOf(tint.wall) + i * 2) % P.walls.length] : tint.wall;
    m.block(rounded(shape, 0.06), z, z + high, wall, { foot: !i });
    windows(m, random, shape, z + high - pane.h - 0.08, 1, { ...pane, skip: i ? -1 : 0 });
    if (!i) {
      door(m, shape, tint.roof);
      if (n < 6 && random() < 0.6) awning(m, shape, 0.37, accent);
    }
    z += high;
    if (i < tiers - 1) {
      m.block(rounded(poly(n, r + 0.025, facing(n)), 0.06), z - 0.02, z + 0.025, random() < 0.5 ? P.white : accent, { foot: false, bevel: 0.012 });
      z += 0.02;
      r *= shrink;
    }
  }
  ROOFS[roof](m, n, r, z, tint.roof, random);
  m.light(0, -0.4, 0.3, 0.9);
  const extra = random();
  const [x, y] = [foot[1][0] * 0.78, foot[1][1] * 0.78];
  if (extra < 0.25) flag(m, x, y, 0, 0.5, accent);
  else if (extra < 0.5) parasol(m, x, y, accent);
  else if (extra < 0.75) tree(m, random, x, y, 0.7);
  else {
    // 拴在门口的气球
    [accent, P.gold, P.pink].forEach((color, i) => {
      const [bx, by, bz] = [x + (i - 1) * 0.07, y + (i % 2) * 0.05, 0.55 + (i % 2) * 0.1];
      m.post(bx, by, 0.005, 0.02, bz, P.white, 4);
      m.ball(bx, by, bz + 0.06, 0.07, [color, 0.3], { rows: 6, sides: 10, flat: 1.15 });
    });
  }
}

// 门前的小东西：给每件事再添一点自己的样子
export function garnish(m, foot, random) {
  const spots = [0, 1].map((k) => [foot[k][0] * 0.88, foot[k][1] * 0.88]);
  for (const [x, y] of spots) {
    const kind = random();
    if (kind < 0.2) for (let i = 0; i < 4; i++) m.ball(x + (random() - 0.5) * 0.14, y + (random() - 0.5) * 0.08, 0.05, 0.03, pick(random, [P.pink, P.gold, P.red, P.white]), { rows: 4, sides: 6 });
    else if (kind < 0.36) m.ball(x, y, 0.07, 0.075, pick(random, P.leaf), { rows: 5, sides: 8 });
    else if (kind < 0.5) lantern(m, x, y, 0.24);
    else if (kind < 0.62) {
      m.post(x, y, 0.01, 0, 0.13, P.wood, 5);
      m.box(x, y, 0.12, 0.07, 0.1, 0.06, pick(random, [P.red, P.blue, P.gold]));
    } else if (kind < 0.74) {
      m.box(x, y, 0.05, 0.16, 0.06, 0.02, P.wood);
      for (const s of [-0.06, 0.06]) m.box(x + s, y, 0, 0.015, 0.05, 0.05, P.ink);
    }
  }
}
