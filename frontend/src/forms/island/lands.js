import { STYLE } from "../town/style.js";
import { pick, PAINT as P, rounded, tree } from "../town/parts.js";

// 每件事把自己的一块地带到岛上：爬山带来山，看海带来沙滩。一个人做过什么，岛就长成什么地形、什么轮廓。
// key 与 shared/scenes.json 一致（测试会核对）。mark 是这片地的标志，画在空出来的格子里；first 是这片地的第一个标志，更大。
const range = (random, a, b) => a + random() * (b - a);

// 一座山：几圈往上收的棱，顶上盖雪
export function peak(m, x, y, r, h, random) {
  const sides = 9;
  const turn = random() * 6;
  const rough = Array.from({ length: sides }, () => range(random, 0.82, 1.14));
  const ring = (k) => {
    const wide = r * (1 - k) ** 1.15;
    return Array.from({ length: sides }, (_, i) => {
      const a = turn + (i / sides) * Math.PI * 2;
      return [x + Math.cos(a) * wide * rough[i], y + Math.sin(a) * wide * rough[(i + 3) % sides], h * k];
    });
  };
  const levels = [0, 0.3, 0.62, 0.99].map(ring);
  const [, rock, high, snow] = [null, STYLE.lands.peak.rock[0], STYLE.lands.peak.rock[1], P.white];
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const [a, b, c, d] = [levels[k][i], levels[k][j], levels[k + 1][j], levels[k + 1][i]];
      m.face([a, b, c, d], [rock, high, snow][k], undefined, 0.9 + (i % 3) * 0.06);
    }
}

export function palm(m, x, y, s, random) {
  const lean = range(random, -0.16, 0.16);
  const top = [x + lean, y + lean * 0.4, 0.52 * s];
  for (let k = 0; k < 4; k++) m.lathe(x + lean * (k / 4) ** 1.4, y + lean * 0.4 * (k / 4) ** 1.4, [[0.034 * s, (0.13 * k) * s], [0.026 * s, (0.13 * (k + 1)) * s]], P.trunk, { sides: 6 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283 + lean * 9;
    const [c, q] = [Math.cos(a), Math.sin(a)];
    const mid = [top[0] + c * 0.17 * s, top[1] + q * 0.17 * s, top[2] + 0.06 * s];
    const end = [top[0] + c * 0.33 * s, top[1] + q * 0.33 * s, top[2] - 0.08 * s];
    const w = 0.055 * s;
    m.slab([[top[0], top[1], top[2]], [mid[0] + q * w, mid[1] - c * w, mid[2]], [end[0], end[1], end[2]], [mid[0] - q * w, mid[1] + c * w, mid[2]]], 0.012, STYLE.lands.shore.leaf);
  }
  m.ball(top[0], top[1], top[2] - 0.02, 0.035 * s, P.orange, { rows: 4, sides: 6 });
}

export function round(m, x, y, s, color) {
  m.post(x, y, 0.03 * s, 0, 0.22 * s, P.trunk, 6);
  m.ball(x, y, 0.36 * s, 0.2 * s, color, { rows: 6, sides: 10 });
  m.ball(x + 0.11 * s, y - 0.06 * s, 0.27 * s, 0.12 * s, color, { rows: 5, sides: 8 });
}

const scatter = (random, n, draw) => {
  for (let i = 0; i < n; i++) draw(range(random, -0.4, 0.4), range(random, -0.4, 0.4), i);
};

export const LANDS = [
  {
    id: "peak", name: "山野", keys: ["hike", "ski", "skydive", "camp", "stars"],
    mark(m, foot, random, first) {
      const h = first ? 1.9 : range(random, 0.9, 1.45);
      peak(m, 0, 0.06, first ? 0.86 : 0.66, h, random);
      if (first) peak(m, 0.46, -0.24, 0.42, h * 0.52, random);
      scatter(random, 3, (x, y) => tree(m, random, x * 1.1, -0.42 + y * 0.2, 0.9, 0.1));
    },
  },
  {
    id: "shore", name: "海边", keys: ["sea", "swim", "trip"],
    mark(m, foot, random, first) {
      m.lid(rounded(foot.map(([x, y]) => [x * 0.72, y * 0.62]), 0.3, 6), 0.024, 0, [P.water, 0.35]);
      const n = first ? 4 : 2;
      for (let i = 0; i < n; i++) palm(m, foot[i][0] * 0.78, foot[i][1] * 0.78, first ? range(random, 1.5, 2) : range(random, 1.1, 1.5), random);
      if (first) m.lathe(0.05, 0, [[0.09, 0.03], [0.14, 0.07], [0.12, 0.09], [0, 0.06]], pick(random, [P.red, P.gold, P.pink]), { sides: 12 });
    },
  },
  {
    id: "bloom", name: "在意的人", keys: ["family", "friend", "love", "pet", "home", "birthday"],
    mark(m, foot, random, first) {
      const { leaf } = STYLE.lands.bloom;
      if (first) round(m, 0, 0.05, 3, leaf[0]);
      else scatter(random, 4, (x, y, i) => round(m, x * 0.9, y * 0.9, range(random, 1, 1.5), leaf[i % leaf.length]));
      scatter(random, 9, (x, y, i) => m.ball(x * 1.15, y * 1.15, 0.02, 0.026, leaf[i % leaf.length], { rows: 3, sides: 5, flat: 0.5 }));
    },
  },
  {
    id: "grove", name: "书与画", keys: ["read", "write", "music", "paint", "study", "photo"],
    mark(m, foot, random, first) {
      const { leaf } = STYLE.lands.grove;
      if (first) round(m, 0, 0.05, 3, leaf[1]);
      else scatter(random, 5, (x, y, i) => round(m, x * 0.9, y * 0.9, range(random, 0.9, 1.5), leaf[i % leaf.length]));
    },
  },
  {
    id: "field", name: "院子", keys: ["cook", "plant", "health", "sprout"],
    mark(m, foot, random, first) {
      // 一垄一垄的地
      const { crop } = STYLE.lands.field;
      const at = (u, v) => [0, 1].map((k) => (foot[0][k] * (1 - u) + foot[1][k] * u) * (1 - v) + (foot[3][k] * (1 - u) + foot[2][k] * u) * v);
      for (let i = 0; i < 6; i++) {
        const v = 0.1 + i * 0.16;
        for (let j = 0; j < 7; j++) m.ball(...at(0.1 + j * 0.133, v), 0.035, first ? 0.075 : 0.06, crop[i % crop.length], { rows: 4, sides: 6, flat: 0.9 });
      }
      if (!first) return;
      // 风车
      m.lathe(0, 0.1, [[0.17, 0], [0.1, 0.82], [0.12, 0.84], [0, 1]], [P.white, 0], { sides: 14 });
      for (let i = 0; i < 4; i++) {
        const a = 0.5 + i * 1.5708;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const p = (l, w) => [c * l - s * w, -0.05, 0.82 + s * l + c * w];
        m.slab([p(0.05, 0), p(0.52, 0), p(0.52, 0.13), p(0.05, 0.1)], 0.015, pick(random, [P.red, P.red, P.orange]));
      }
    },
  },
  {
    id: "lane", name: "街巷", keys: ["city", "work", "run", "cycle", "train"],
    mark(m, foot, random, first) {
      const { roof } = STYLE.lands.lane;
      if (first) {
        // 钟楼
        m.block(rounded([[-0.17, -0.17], [0.17, -0.17], [0.17, 0.17], [-0.17, 0.17]], 0.03), 0, 1.35, P.white);
        m.peak(rounded([[-0.22, -0.22], [0.22, -0.22], [0.22, 0.22], [-0.22, 0.22]], 0.04), 1.33, 0.5, roof[0]);
        m.face(Array.from({ length: 12 }, (_, i) => [Math.cos(i * 0.5236) * 0.12, -0.178, 1.12 + Math.sin(i * 0.5236) * 0.12]), [P.warm, 1], [0, -1, 0]);
        m.light(0, -0.25, 1.12, 0.9);
        return;
      }
      // 一小片矮房子
      scatter(random, 5, (x, y, i) => {
        const [w, h] = [range(random, 0.13, 0.19), range(random, 0.16, 0.4)];
        const box = [[x - w, y - w], [x + w, y - w], [x + w, y + w], [x - w, y + w]];
        m.block(rounded(box, 0.02), 0, h, P.white);
        m.peak(rounded(box, 0.02), h - 0.01, 0.17, roof[i % roof.length]);
      });
    },
  },
];
const known = new Map(LANDS.flatMap(({ keys }, i) => keys.map((key) => [key, i])));
// key 是 null：不知道是哪一类，归 -1，长成平常的草地
export const landOf = (item, index = 0) => (item?.key === null ? -1 : known.get(item?.key) ?? index % LANDS.length);
export const grassOf = (land) => STYLE.lands[LANDS[land].id].grass;
