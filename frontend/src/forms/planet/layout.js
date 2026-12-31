import { rng } from "../town/random.js";
import { sideOf, SIDES } from "../town/kinds.js";
import { STYLE } from "../town/style.js";

// 小星球的平面图：纯数据。每一面（身边的人、远方、学与做……）是一块大陆，新的一件挨着同一面的长。
// 位置只记方向；星球随件数变大（radius），已有的方向不变。spots 的 x y z 是单位球面上的方向，乘 radius 才是位置。
//   nodes / branches：nodes[1] 是第一件事之前的起点；branches[i] 连到同一面里最近的那一件，没有就连到最近的一件
//   branches[i].sea 为 true 时两头不是同一面，走的是海路
const MANY = 1100; // 候选的落脚点
export const MOST = 500;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = (v) => v.map((k) => k / (Math.hypot(...v) || 1));
export const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));

const gap = (i) => Math.min(1.05, 2.2 / Math.sqrt(i + 3)); // 第 i 件至少离别人多远（弧度）
export const START = unit([0.3, -0.905, 0.3]); // 空的一年，灯在这里等；第一件就落在旁边
// 一级一级长大，不是每多一件都变：大多数时候只在旁边添一块地
export const radiusOf = (count) => Math.ceil(Math.max(1.6, STYLE.spread / gap(Math.max(0, count - 1))) * 5) / 5;

export function layout(count, items = [], seed = 1) {
  const n = Math.min(count, MOST);
  const random = rng(seed * 104729 + 5);
  const spin = random() * 6.28;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const places = Array.from({ length: MANY }, (_, i) => {
    const z = 1 - (2 * (i + 0.5)) / MANY;
    const a = spin + i * golden;
    const r = Math.sqrt(1 - z * z);
    return unit([Math.cos(a) * r + (random() - 0.5) * 0.05, Math.sin(a) * r + (random() - 0.5) * 0.05, z + (random() - 0.5) * 0.05]);
  });
  const homes = SIDES.map((_, i) => {
    const a = spin + (i * Math.PI * 2 * 2) / SIDES.length;
    const z = [0.35, -0.3, 0.62, -0.05, -0.68][i];
    return [Math.cos(a) * Math.sqrt(1 - z * z), Math.sin(a) * Math.sqrt(1 - z * z), z];
  });
  const room = new Float32Array(MANY).fill(9); // 每个落脚点离最近的房子多远
  const kin = SIDES.map(() => new Float32Array(MANY).fill(9)); // 离同一面最近的一件多远
  const [dirs, sides] = [[], []];
  const nodes = [point([0, -1, 0], -1)];
  const branches = [];
  for (let i = 0; i < n; i++) {
    const side = sideOf(items[i], i);
    let best = -1;
    const lonely = !sides.includes(side);
    const score = (k) => (!i ? angle(places[k], START) : lonely ? angle(places[k], homes[side]) : kin[side][k] + angle(places[k], homes[side]) * 0.25);
    let least = Infinity;
    // 先守着大陆之间的海；实在没地方了，才挨过去
    for (const apart of [STYLE.apart, 1.5, 1]) {
      if (best >= 0) break;
      for (let k = 0; k < MANY; k++) {
        if (room[k] < gap(i) || kin.some((far, s) => s !== side && far[k] < gap(i) * apart)) continue;
        const s = score(k);
        if (s < least) [best, least] = [k, s];
      }
    }
    if (best < 0) best = room.indexOf(Math.max(...room));
    const dir = places[best];
    if (!i) nodes.push(point(unit([dir[0], dir[1], dir[2] - 0.5]), 0));
    const closest = (ok) => dirs.reduce((b, d, k) => (ok(k) && (b < 0 || angle(d, dir) < angle(dirs[b], dir)) ? k : b), -1);
    const brother = closest((k) => sides[k] === side && angle(dirs[k], dir) < Math.max(0.9, gap(i) * 1.6));
    const parent = brother >= 0 ? brother : closest(() => true);
    const from = parent < 0 ? 1 : branches[parent].tip;
    const path = [from];
    const a = [nodes[from].x, nodes[from].y, nodes[from].z];
    const steps = Math.max(4, Math.ceil(angle(a, dir) / 0.03));
    for (let k = 1; k <= steps; k++) path.push(nodes.push(point(slerp(a, dir, k / steps), path.at(-1))) - 1);
    const tip = path.at(-1);
    branches.push({ path, tip, sea: brother < 0, side, from: parent });
    dirs.push(dir);
    sides.push(side);
    for (let k = 0; k < MANY; k++) {
      const d = angle(places[k], dir);
      room[k] = Math.min(room[k], d);
      kin[side][k] = Math.min(kin[side][k], d);
    }
  }
  const radius = radiusOf(n);
  return {
    seed, radius, ball: true, nodes, branches, homes,
    spots: dirs.map((d, i) => spot(d, sides[i])),
  };
}

const point = ([x, y, z], parent) => ({ x, y, z, parent });

export function slerp(a, b, t) {
  const w = angle(a, b);
  if (w < 1e-4) return b;
  const [p, q] = [Math.sin((1 - t) * w) / Math.sin(w), Math.sin(t * w) / Math.sin(w)];
  return a.map((k, i) => k * p + b[i] * q);
}

const HALF = 0.46;
const FOOT = [[-HALF, -HALF], [HALF, -HALF], [HALF, HALF], [-HALF, HALF]];

// 房子立在球面上：上是背着球心，右是朝东
export function spot(dir, side) {
  const right = unit(Math.abs(dir[2]) > 0.98 ? [1, 0, 0] : [-dir[1], dir[0], 0]);
  return { x: dir[0], y: dir[1], z: dir[2], up: dir, right, size: 1, foot: FOOT, side };
}

export function route({ nodes, branches }, index) {
  return branches[index].path.map((i) => nodes[i]);
}
