import { tree, lantern, PAINT, rounded, inset, yard } from "../town/parts.js";
import { Mesh } from "../town/mesh.js";
import { cutAt, pave, stones } from "../town/roads.js";
import { rng } from "../town/random.js";
import { howMany, people } from "../town/people.js";
import { STYLE } from "../town/style.js";
import { route, TOWARD } from "./layout.js";
import { LANDS } from "./lands.js";

// 岛上除了房子以外的东西：广场、树、池塘、路、云、小船。换风格改这里。
const YAW = Math.atan2(TOWARD[1], TOWARD[0]);
const UP = [0, 0, 1];

export const frameOf = (spot) => ({ o: [spot.x, spot.y, 0], x: spot.right, y: [-spot.right[1], spot.right[0], 0], z: UP, scale: spot.size });

export const extras = (plan, piece) => dress(plan, piece, (spot) => LANDS[spot.land]?.mark);

// markOf(spot) → 这一格画什么标志；没有就种树
export function* dress(plan, piece, markOf) {
  yield piece("plaza", frameOf(plan.plaza), (m) => plaza(m, plan.plaza.foot));
  for (const [k, spot] of plan.greens.entries())
    yield { ...piece(`green/${k}/${spot.land}/${spot.x}`, frameOf(spot), (m) => (markOf(spot) ? markOf(spot)(m, spot.foot, rng(plan.seed * 31 + k * 97 + 5), spot.first) : green(m, spot.foot, rng(plan.seed * 31 + k * 97 + 5)))), step: spot.step < 0 ? undefined : spot.step };
}

function plaza(m, foot) {
  yard(m, foot, 0xffe9c9, 0.03);
  m.lathe(0, 0, [[0.34, 0.03], [0.34, 0.1], [0.29, 0.1], [0.29, 0.07], [0, 0.07]], PAINT.white, { sides: 26 });
  m.lathe(0, 0, [[0.29, 0.085], [0, 0.085]], [PAINT.water, 0.5], { sides: 26 });
  m.lathe(0, 0, [[0.05, 0.08], [0.035, 0.3], [0.15, 0.34], [0.15, 0.37], [0, 0.35]], PAINT.white, { sides: 16 });
  m.lathe(0, 0, [[0.03, 0.35], [0.02, 0.5], [0, 0.52]], [0xdff8ff, 0.7], { sides: 8 });
  for (const [x, y] of foot) lantern(m, x * 0.86, y * 0.86, 0.36);
}

function green(m, foot, random) {
  const kind = random();
  if (kind < 0.22) {
    m.lid(rounded(inset(foot, 0.16), 0.25, 6), 0.022, 0, [PAINT.water, 0.35]);
    for (let i = 0; i < 5; i++) m.ball((random() - 0.5) * 0.8, (random() - 0.5) * 0.8, 0.03, 0.06, PAINT.stone, { rows: 3, sides: 6, flat: 0.7 });
    tree(m, random, 0.36, 0.34, 1.1);
  } else {
    const n = 3 + Math.floor(random() * 4);
    const pine = random() < 0.3 ? 0.1 : undefined;
    for (let i = 0; i < n; i++) tree(m, random, (random() - 0.5) * 0.74, (random() - 0.5) * 0.74, 1 + random() * 0.6, pine);
    for (let i = 0; i < 4; i++) m.ball((random() - 0.5) * 0.9, (random() - 0.5) * 0.9, 0.03, 0.03, [PAINT.pink, PAINT.gold, PAINT.white][i % 3], { rows: 3, sides: 5 });
  }
}

// only 是只画第几步的（正在伸出去的那条，伸到 grown）；without 是先不画第几步的
export function roads(m, plan, only, grown, items, without) {
  const ups = (points) => points.map(() => UP);
  const at = (n) => [n.x, n.y, 0];
  const laid = only === null ? new Set() : null;
  plan.branches.forEach(({ path }, i) => {
    if ((only !== null && i !== only) || i === without) return;
    const points = path.slice(0, -1).map((k) => at(plan.nodes[k]));
    if (points.length > 1) pave(m, cutAt(points, grown), ups(points), { laid });
  });
  if (only === null) {
    const ring = [1, 2, 3, 4, 1].map((k) => at(plan.nodes[k]));
    pave(m, ring, ups(ring), { laid });
  }
  for (const link of plan.links) {
    if ((only !== null && link.step !== only) || link.step === without) continue;
    const points = cutAt(link.path.map(at), grown);
    pave(m, points, ups(points), { laid });
    stones(m, points, ups(points), link.side, { laid });
  }
}

// 一只小帆船，船头朝 -x
export function boat(m, i) {
  m.block([[-0.34, 0], [-0.2, -0.13], [0.24, -0.13], [0.24, 0.13], [-0.2, 0.13]].reduce((all, p, k, list) => (k ? all : rounded(list, 0.05)), []), -0.04, 0.12, i ? PAINT.blue : PAINT.red, { foot: false });
  m.post(0, 0, 0.014, 0.1, 0.72, PAINT.white, 5);
  m.slab([[-0.02, 0, 0.7], [-0.02, 0, 0.2], [-0.27, 0.05, 0.2], [-0.04, 0.02, 0.66]], 0.015, [PAINT.white, 0.35]);
  m.slab([[0.03, 0, 0.66], [0.03, 0, 0.18], [0.27, 0.06, 0.18], [0.05, 0.02, 0.62]], 0.015, [i ? PAINT.gold : PAINT.pink, 0.35]);
}

// 会动的：云、绕着岛走的小船、路上的小人。pose(t) = { move 挪到哪, spin 转成什么朝向 }
export function movers(plan) {
  const random = rng(plan.seed + 400);
  const list = [];
  const r = plan.radius;
  for (let i = 0; i < STYLE.clouds; i++) {
    const m = new Mesh();
    const s = 0.5 + random() * 0.35;
    for (let k = 0; k < 5; k++) m.ball((k - 2) * 0.55 * s, (random() - 0.5) * 0.5 * s, 0, (0.62 - Math.abs(k - 2) * 0.13) * s, 0xffffff, { flat: 0.62, rows: 7, sides: 12 });
    const turn = 1.0 + i * 1.62 + random() * 0.5;
    list.push({ mesh: m, cloud: true, pose: (t) => {
      const a = YAW + Math.PI + (i - 1.5) * 0.62 + Math.sin(t * 0.03 + turn) * 0.16;
      return { move: [Math.cos(a) * (r + 1.7), Math.sin(a) * (r + 1.7), 2.1 + s + Math.sin(t * 0.5 + i) * 0.05] };
    } });
  }
  for (let i = 0; i < 2; i++) {
    const m = new Mesh();
    boat(m, i);
    list.push({ mesh: m, pose: (t) => {
      const a = YAW + (i ? 0.85 : -0.7) + Math.sin(t * 0.05 + i * 2) * 0.22;
      return { move: [Math.cos(a) * (r + 1.25 + i * 0.3), Math.sin(a) * (r + 1.25 + i * 0.3), -0.16 + Math.sin(t * 1.6 + i * 2) * 0.03] };
    } });
  }
  const at = (n) => [n.x, n.y, 0];
  const ring = [1, 2, 3, 4, 1].map((k) => at(plan.nodes[k]));
  const walks = plan.branches.map((_, i) => route(plan, i).map(at).slice(1)).map((path) => path.slice(0, -9));
  list.push(...people([ring, ring, ...walks], howMany(plan.spots.length), plan.seed, () => UP));
  return list;
}
