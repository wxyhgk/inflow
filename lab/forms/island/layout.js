import { rng } from "../../algorithms/random.js";
import { createNoise3D } from "../../algorithms/noise.js";
import { center, townGrid } from "../../town/grid.js";
import { inset } from "../../town/mesh.js";
import { sideOf } from "../../town/kinds.js";
import { STYLE } from "../../town/style.js";

// 岛屿小镇的平面图：纯数据，没有浏览器的东西。
//   地上先有一张不规则网格，广场在正中；一件事占一格，从广场往外一圈一圈长。每五格左右留一格种树。
//   spots[i] = { x, y, z, up, right, size, foot }：第 i 件事的地块；foot 是四个角（本地坐标，第一条边朝着看的人）
//   greens[k] = 同上，外加 step：随第几件事一起出现
//   nodes / branches：路。nodes[0] 是广场；branches[i].path 从已有的路口走到第 i 块地
//   land = [{ x, y, r, step }…]：岛由这些圆融成
// n 件的结果是 n+1 件的前缀；网格只由 seed 决定。最多 MOST 件。
export const TOWARD = [-0.42, -0.907]; // 从岛指向看的人
const RADIUS = 9;
export const MOST = 700;

const plans = new Map();
const planOf = (seed) => {
  if (!plans.has(seed)) plans.set(seed, prepare(seed));
  return plans.get(seed);
};

export function layout(count, items = [], seed = 1) {
  const plan = planOf(seed);
  const n = Math.min(count, MOST);
  while (plan.spots.length < n) plan.next();
  const upTo = (list) => list.slice(0, list.findIndex((one) => one.step >= n) < 0 ? undefined : list.findIndex((one) => one.step >= n));
  return {
    seed,
    nodes: plan.nodes.slice(0, n ? plan.branches[n - 1].tip + 1 : plan.first),
    branches: plan.branches.slice(0, n),
    spots: plan.spots.slice(0, n),
    greens: upTo(plan.greens),
    land: upTo(plan.land),
    links: linksOf(plan, n, items),
    radius: Math.max(...upTo(plan.land).map((b) => Math.hypot(b.x, b.y) + b.r)),
    bounds: boundsOf(upTo(plan.land)),
    plaza: plan.plaza,
  };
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

function prepare(seed) {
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

  // 从广场往外长：总挑离中心近的，带一点起伏，边缘才不是正圆
  const cost = middles.map(([x, y]) => Math.hypot(x, y) + noise(x * 0.16, y * 0.16, 3) * 1.5 + random() * 0.5);
  const taken = new Set([start]);
  const edge = new Set();
  const spread = (i) => cells[i].forEach((a) => around[a].forEach((j) => !taken.has(j) && edge.add(j)));
  spread(start);
  const claim = () => {
    let best = -1;
    for (const i of edge) if (best < 0 || cost[i] < cost[best]) best = i;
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

  const plan = { nodes: [{ x: 0, y: 0, z: 0, parent: -1 }], branches: [], spots: [], greens: [], land: [{ x: 0, y: 0, r: 1.95, step: -1 }], plaza: plot(start), points, near };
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
  const ground = (i, at) => plan.land.push({ x: middles[i][0], y: middles[i][1], r: 0.98, step: at });

  // 空的一年也有几棵树
  for (let k = 0; k < 2; k++) {
    const i = claim();
    plan.greens.push({ ...plot(i), step: -1 });
    ground(i, -1);
  }

  let since = 0;
  plan.next = () => {
    const at = plan.spots.length;
    if (at > 2 && since > 1 && random() < STYLE.green) {
      const i = claim();
      plan.greens.push({ ...plot(i), step: at });
      ground(i, at);
      since = 0;
    }
    since++;
    const i = claim();
    ground(i, at);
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
