import { rng } from "../town/random.js";
import { createNoise3D } from "../town/noise.js";
import { center, townGrid } from "../town/grid.js";
import { inset } from "../town/mesh.js";
import { sideOf } from "../town/kinds.js";
import { STYLE } from "../town/style.js";
import { LANDS, landOf } from "./lands.js";

// 岛屿小镇的平面图：纯数据，没有浏览器的东西。
//   地上先有一张不规则网格，广场在正中；一件事占一格。同一类事（lands.js）往同一个方向长，岛的轮廓就是这个人做过的事。每几格留一格给这片地的标志：山、棕榈、花树……
//   spots[i] = { x, y, z, up, right, size, foot }：第 i 件事的地块；foot 是四个角（本地坐标，第一条边朝着看的人）
//   greens[k] = 同上，外加 step：随第几件事一起出现；land：是哪片地的，first：这片地的第一个标志
//   nodes / branches：路。nodes[0] 是广场；branches[i].path 从已有的路口走到第 i 块地
//   land = [{ x, y, r, step, kind }…]：岛由这些圆融成，kind 是哪片地
//   areas = [{ land, x, y, r, count, items }…]：每片地在哪、多大、有哪几件事
// n 件的结果是 n+1 件的前缀；网格只由 seed 决定，往哪长由前面那些事的类别决定。最多 MOST 件。
export const TOWARD = [-0.42, -0.907]; // 从岛指向看的人
const RADIUS = 9;
export const MOST = 700;

// 同一个种子的网格只算一次；同一串事接着长，换了一串就重来
const grids = new Map();
const plans = new Map();
const KEEP = 12;
function planOf(seed, lands) {
  const kept = plans.get(seed) ?? plans.set(seed, []).get(seed);
  let plan = kept.find(({ grown }) => grown.every((land, i) => i >= lands.length || land === lands[i]));
  if (!plan) {
    if (!grids.has(seed)) grids.set(seed, gridOf(seed));
    kept.push((plan = prepare(seed, grids.get(seed))));
    if (kept.length > KEEP) kept.shift();
  }
  while (plan.spots.length < lands.length) plan.next(lands[plan.spots.length]);
  return plan;
}

export function layout(count, items = [], seed = 1) {
  const n = Math.min(count, MOST);
  const lands = Array.from({ length: n }, (_, i) => landOf(items[i], i));
  const plan = planOf(seed, lands);
  const upTo = (list) => {
    const end = list.findIndex((one) => one.step >= n);
    return end < 0 ? [...list] : list.slice(0, end);
  };
  const land = upTo(plan.land);
  const spots = plan.spots.slice(0, n);
  return {
    seed,
    shape: lands.join(","), // 哪几类事、什么先后：一样就是同一座岛，前缀一样就是接着长
    nodes: plan.nodes.slice(0, n ? plan.branches[n - 1].tip + 1 : plan.first),
    branches: plan.branches.slice(0, n),
    spots,
    greens: upTo(plan.greens),
    land,
    areas: areasOf(spots, lands),
    links: linksOf(plan, n, items),
    radius: Math.max(...land.map((b) => Math.hypot(b.x, b.y) + b.r)),
    bounds: boundsOf(land),
    plaza: { ...plan.plaza, land: lands[0] },
  };
}

function areasOf(spots, lands) {
  return LANDS.map((_, land) => {
    const items = lands.flatMap((one, i) => (one === land ? [i] : []));
    if (!items.length) return null;
    const [x, y] = ["x", "y"].map((k) => items.reduce((sum, i) => sum + spots[i][k], 0) / items.length);
    return { land, x, y, z: 0, r: Math.max(...items.map((i) => Math.hypot(spots[i].x - x, spots[i].y - y))) + 0.9, count: items.length, items };
  }).filter(Boolean);
}

// 整座岛的中心和大小，镜头用
function boundsOf(land) {
  const [left, right] = [Math.min(...land.map((b) => b.x - b.r)), Math.max(...land.map((b) => b.x + b.r))];
  const [low, high] = [Math.min(...land.map((b) => b.y - b.r)), Math.max(...land.map((b) => b.y + b.r))];
  const [x, y] = [(left + right) / 2, (low + high) / 2];
  return { x, y, r: Math.max(...land.map((b) => Math.hypot(b.x - x, b.y - y) + b.r)) };
}

export function route({ nodes, branches }, index) {
  const path = [];
  for (let i = branches[index].tip; i >= 0; i = nodes[i].parent) path.push(nodes[i]);
  return smoothPath(path.reverse(), 0.07);
}

// 把折线切成等长的小步，光才走得匀
function smoothPath(points, step) {
  return points.flatMap((to, i) => {
    if (!i) return [to];
    const from = points[i - 1];
    const n = Math.max(1, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / step));
    return Array.from({ length: n }, (_, k) => ({ x: from.x + ((to.x - from.x) * (k + 1)) / n, y: from.y + ((to.y - from.y) * (k + 1)) / n, z: 0 }));
  });
}

function gridOf(seed) {
  const random = rng(seed * 7919 + 11);
  const noise = createNoise3D(random);
  const { points, cells } = townGrid(RADIUS, random);
  const middles = cells.map((cell) => center(points, cell));
  const start = middles.reduce((best, m, i) => (Math.hypot(...m) < Math.hypot(...middles[best]) ? i : best), 0);
  const [ox, oy] = middles[start];
  for (const p of [...points, ...middles]) [p[0], p[1]] = [p[0] - ox, p[1] - oy];

  const near = points.map(() => new Set()); // 顶点连着哪些顶点：能走的街
  const around = points.map(() => []); // 顶点挨着哪些格
  cells.forEach((cell, i) => cell.forEach((a, k) => {
    const b = cell[(k + 1) % 4];
    near[a].add(b);
    near[b].add(a);
    around[a].push(i);
  }));

  const rough = middles.map(([x, y]) => noise(x * 0.16, y * 0.16, 3) * 1.1 + random() * 0.4);
  return { points, cells, middles, start, near, around, rough };
}

// 头一类事横着长（对着看的人），后来的各找各的方向，隔开一个黄金角
const ACROSS = Math.atan2(TOWARD[1], TOWARD[0]) + Math.PI / 2;
const GOLDEN = 2.39996;

function prepare(seed, { points, cells, middles, start, near, around, rough }) {
  const random = rng(seed * 104729 + 5);
  const first = ACROSS + (random() < 0.5 ? Math.PI : 0) + (random() - 0.5) * 0.9;
  const ways = new Map(); // 哪类事 → 往哪长
  const wayOf = (land) => {
    if (!ways.has(land)) {
      const a = first + ways.size * GOLDEN;
      ways.set(land, [Math.cos(a), Math.sin(a)]);
    }
    return ways.get(land);
  };
  // 离广场近、又在自己那个方向上的先占。带一点起伏，岸线才不整齐
  const cost = (i, [dx, dy]) => {
    const [x, y] = middles[i];
    const [ahead, aside] = [x * dx + y * dy, Math.abs(x * dy - y * dx)];
    return (ahead > 0 ? ahead / STYLE.stretch : -ahead * 2.4) + aside * STYLE.stretch + rough[i];
  };
  const taken = new Set([start]);
  const edge = new Set();
  const spread = (i) => cells[i].forEach((a) => around[a].forEach((j) => !taken.has(j) && edge.add(j)));
  spread(start);
  const claim = (way) => {
    let [best, least] = [-1, Infinity];
    for (const i of edge) {
      const c = cost(i, way);
      if (c < least) [best, least] = [i, c];
    }
    edge.delete(best);
    taken.add(best);
    spread(best);
    return best;
  };

  const plot = (i) => {
    const corners = cells[i].map((id) => points[id]);
    const facing = corners.map((a, k) => {
      const b = corners[(k + 1) % 4];
      return ((b[1] - a[1]) * TOWARD[0] - (b[0] - a[0]) * TOWARD[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]);
    });
    const front = facing.indexOf(Math.max(...facing));
    const turned = inset([0, 1, 2, 3].map((k) => corners[(front + k) % 4]), STYLE.gap);
    const [x, y] = middles[i];
    const along = [turned[1][0] - turned[0][0] + turned[2][0] - turned[3][0], turned[1][1] - turned[0][1] + turned[2][1] - turned[3][1]];
    const long = Math.hypot(...along);
    const right = [along[0] / long, along[1] / long, 0];
    const size = long / 2 / 0.92;
    const foot = turned.map(([px, py]) => {
      const [dx, dy] = [(px - x) / size, (py - y) / size];
      return [dx * right[0] + dy * right[1], dy * right[0] - dx * right[1]];
    });
    return { x, y, z: 0, up: [0, 0, 1], right, size, foot };
  };

  const plan = { nodes: [{ x: 0, y: 0, z: 0, parent: -1 }], branches: [], spots: [], greens: [], grown: [], land: [{ x: 0, y: 0, r: 1.95, step: -1 }], plaza: plot(start), points, near };
  const nodeAt = new Map(); // 网格顶点 → 路上的节点
  const doors = [];
  plan.doors = doors;
  const step = (id, parent) => {
    const node = plan.nodes.push({ x: points[id][0], y: points[id][1], z: 0, parent }) - 1;
    nodeAt.set(id, node);
    return node;
  };
  cells[start].forEach((id) => step(id, 0));
  plan.first = plan.nodes.length;
  const ground = (i, at, kind) => plan.land.push({ x: middles[i][0], y: middles[i][1], r: 0.98, step: at, kind });

  // 空的一年也有几棵树
  for (let k = 0; k < 2; k++) {
    const i = claim([0, 0]);
    plan.greens.push({ ...plot(i), step: -1 });
    ground(i, -1);
  }

  const since = new Map(); // 每片地，上一个标志之后又来了几件
  plan.next = (kind) => {
    const at = plan.spots.length;
    const way = wayOf(kind);
    const first = !since.has(kind);
    plan.grown.push(kind);
    const i = claim(way);
    ground(i, at, kind);
    if (first || (since.get(kind) > 1 && random() < STYLE.green)) {
      const k = claim(way);
      plan.greens.push({ ...plot(k), step: at, land: kind, first });
      ground(k, at, kind);
      since.set(kind, 0);
    }
    since.set(kind, since.get(kind) + 1);
    // 走最短的街，接到已有的路上
    const from = new Map(cells[i].map((id) => [id, null]));
    const queue = [...cells[i]];
    let end = queue.find((id) => nodeAt.has(id));
    for (let q = 0; end === undefined; q++)
      for (const id of near[queue[q]]) {
        if (from.has(id)) continue;
        from.set(id, queue[q]);
        queue.push(id);
        if (nodeAt.has(id)) end ??= id;
      }
    const path = [nodeAt.get(end)];
    let id = from.get(end);
    for (; id != null; id = from.get(id)) path.push(step(id, path.at(-1)));
    const spot = plot(i);
    doors.push([...nodeAt].find(([, node]) => node === path.at(-1))[0]);
    const tip = plan.nodes.push({ x: spot.x, y: spot.y, z: 0, parent: path.at(-1) }) - 1;
    plan.branches.push({ path: [...path, tip], tip });
    plan.spots.push(spot);
  };
  return plan;
}

// 有关联的事：连到附近、更早、同一面的那一件，沿着街走
function linksOf({ spots, doors, points, near }, n, items) {
  const links = [];
  for (let i = 1; i < Math.min(n, items.length); i++) {
    const side = sideOf(items[i], i);
    let best = -1;
    const far = (k) => Math.hypot(spots[k].x - spots[i].x, spots[k].y - spots[i].y);
    for (let k = 0; k < i; k++) if (sideOf(items[k], k) === side && far(k) < 4.2 && (best < 0 || far(k) < far(best))) best = k;
    if (best < 0) continue;
    const from = new Map([[doors[i], null]]);
    const queue = [doors[i]];
    for (let q = 0; q < queue.length && !from.has(doors[best]); q++)
      for (const id of near[queue[q]]) if (!from.has(id)) from.set(id, queue[q]), queue.push(id);
    const path = [];
    for (let id = doors[best]; id != null; id = from.get(id)) path.push({ x: points[id][0], y: points[id][1], z: 0 });
    links.push({ from: best, to: i, step: i, side, path });
  }
  return links;
}
