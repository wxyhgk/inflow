import { build } from "../town/buildings.js";
import { circle, door, inset, lantern, PAINT as P, pick, rounded, tree, windows, yard } from "../town/parts.js";
import { STYLE } from "../town/style.js";

// 现代城市的楼：玻璃塔楼，屋顶上放着这件事本来的样子（书、帐篷、跑道……），所以远远也认得出是哪一类。
const { city: C } = STYLE;
const range = (random, a, b) => a + random() * (b - a);

// 一层一层的玻璃，中间夹着白色的楼板；几扇窗夜里亮着
function glass(m, shape, z0, z1, color, random) {
  const floors = Math.max(1, Math.round((z1 - z0) / C.floor));
  const h = (z1 - z0) / floors;
  for (let f = 0; f < floors; f++) {
    const z = z0 + f * h;
    m.block(shape, z, z + h * 0.8, [color, random() < STYLE.lit ? 0.62 : 0.08], { foot: !f && z0 < 0.2, bevel: 0.008 });
    m.block(shape.map(([x, y, nx, ny]) => [x + nx * 0.018, y + ny * 0.018, nx, ny]), z + h * 0.8, z + h, C.frame, { foot: false, bevel: 0.008 });
  }
}

const PLANS = [
  (foot) => rounded(foot, 0.05),
  (foot) => rounded(foot, 0.24, 6),
  (foot) => circle(0, 0, Math.min(...foot.map((p) => Math.hypot(...p))) * 0.86, 22),
];

export function tower(m, item, foot, random, frame) {
  if (item.done === false) return build(m, item, foot, random, frame); // 还没做的事仍是一块亮灯的工地
  m.frame(frame);
  yard(m, foot, 0xe3e8f2);
  const color = pick(random, C.glass);
  const plan = pick(random, PLANS);
  const top = range(random, ...C.height) ** 1.1;
  const base = inset(foot, 0.12);
  // 底下一层大堂，上面收一次或两次
  m.block(rounded(base, 0.06), 0, 0.26, C.frame, { bevel: 0.02 });
  windows(m, random, base, 0.06, 1, { w: 0.2, h: 0.15, gap: 0.26, lit: 1, skip: 0 });
  door(m, base, color);
  const step = random() < 0.5 && top > 1.2 ? range(random, 0.45, 0.7) : 1;
  glass(m, plan(inset(foot, 0.17)), 0.26, 0.26 + top * step, color, random);
  if (step < 1) glass(m, plan(inset(foot, 0.25)), 0.26 + top * step, 0.26 + top, color, random);
  const high = 0.26 + top;
  lantern(m, foot[1][0] * 0.88, foot[1][1] * 0.88, 0.28);
  if (random() < 0.5) tree(m, random, foot[3][0] * 0.86, foot[3][1] * 0.86, 0.7, 0.5);
  const { up, scale } = m;
  const o = frame.o.map((v, k) => v + up[k] * high * scale);
  build(m, item, foot, random, { ...frame, o, scale: frame.scale * C.roof });
}

// 街区之间：第一格是一座地标，其余是口袋公园
export function mark(m, foot, random, first) {
  if (!first) {
    yard(m, foot, 0xa8dc92);
    for (let i = 0; i < 4; i++) tree(m, random, range(random, -0.34, 0.34), range(random, -0.34, 0.34), range(random, 0.9, 1.4));
    m.lid(circle(0.12, -0.16, 0.17, 16), 0.032, 0, [P.water, 0.4]);
    return;
  }
  const color = pick(random, C.glass);
  const high = range(random, 3, 3.9);
  yard(m, foot, 0xe3e8f2);
  [[0.4, 0, 0.42], [0.32, 0.42, 0.74], [0.22, 0.74, 1]].forEach(([r, a, b]) => glass(m, circle(0, 0, r, 24), high * a + 0.03, high * b, color, random));
  m.lathe(0, 0, [[0.22, high], [0.05, high + 0.28], [0.014, high + 0.3], [0.01, high + 0.95], [0, high + 0.97]], C.frame, { sides: 18 });
  m.ball(0, 0, high + 0.98, 0.04, [P.red, 1], { rows: 5, sides: 8 });
  m.light(0, 0, high + 0.98, 0.9, 0xff8a7a);
  m.light(0, -0.4, 0.3, 1.2);
}
