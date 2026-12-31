import { chance, place } from "../scatter.js";

// 小树的生长规则。每件事在现有的树上多长一根枝，先前的枝不动：
// n 件事的树，永远是 n+1 件事那棵树的一部分，所以新的一件可以立刻接着长。
// 坐标：树根 (0,0)，y 向上，整棵树高约 1。
const STEP = 0.026;
const TIP = 0.0042;
const BASE = 15; // 树本来就有的枝，还没挂灯；没有它们，头几件事会长得像一根棍子
const CROWN = { y: 0.66, rx: 0.47, ry: 0.31 };

export function growTree(count) {
  const nodes = [];
  const add = (x, y, parent) => nodes.push({ x, y, parent, load: 0 }) - 1;
  let last = add(0, 0, -1);
  for (let y = STEP; y < 0.36; y += STEP) last = add(Math.sin(y * 9) * 0.016, y, last);

  const branches = [];
  let taken = [];
  let next = 1;
  for (let i = -BASE; i < count; i++) {
    if (i === 0) [taken, next] = [[], 1]; // 灯自己排位置，不必避开空枝
    const found = place(taken, next, CROWN);
    next = found.next;
    taken.push(found.spot);
    if (i < 0) found.spot = { x: found.spot.x * 0.82, y: CROWN.y + (found.spot.y - CROWN.y) * 0.86 };

    // 从最近、又在下方的位置分枝，枝条才会向上长
    let [from, best] = [0, Infinity];
    nodes.forEach((node, index) => {
      const rise = found.spot.y - node.y;
      const cost = Math.hypot(found.spot.x - node.x, rise) + Math.max(0, 0.05 - rise) * 3 + Math.max(0, 0.2 - node.y) * 2;
      if (cost < best) [from, best] = [index, cost];
    });

    const path = [from];
    const back = nodes[nodes[from].parent] ?? { x: 0, y: -1 };
    let heading = Math.atan2(nodes[from].y - back.y, nodes[from].x - back.x);
    let at = nodes[from];
    for (let n = 0; n < 60; n++) {
      const [dx, dy] = [found.spot.x - at.x, found.spot.y - at.y];
      const left = Math.hypot(dx, dy);
      if (left < STEP) break;
      const turn = Math.atan2(dy, dx) - heading;
      const bend = Math.atan2(Math.sin(turn), Math.cos(turn));
      // 先顺着老枝的方向，再慢慢弯向自己的位置；快到时必须对准，免得绕圈
      heading += bend * Math.max(Math.min(1, 0.2 + n * 0.09), Math.min(1, (STEP * 3) / left));
      heading += (chance(i * 31 + n) - 0.5) * 0.22 * Math.min(1, left * 4);
      const index = add(at.x + Math.cos(heading) * STEP, at.y + Math.sin(heading) * STEP, path.at(-1));
      path.push(index);
      at = nodes[index];
    }
    path.push(add(found.spot.x, found.spot.y, path.at(-1))); // 梢头正好落在选定的位置，灯才不会挤在一起
    if (i >= 0) branches.push({ path, tip: path.at(-1) });
  }

  // 枝有多粗，取决于它托着多少枝：子代截面之和等于母枝
  const tips = new Set(nodes.keys());
  nodes.forEach((n) => tips.delete(n.parent));
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i];
    if (tips.has(i)) node.load += TIP ** 2;
    node.load += 0.0000022; // 越靠近根越粗
    if (node.parent >= 0) nodes[node.parent].load += node.load;
    node.r = Math.sqrt(node.load);
  }
  return { nodes, branches, spots: branches.map(({ tip }) => nodes[tip]) };
}
