import { angle, slerp, spot as spotAt, unit } from "../planet/layout.js";
import { rng } from "../town/random.js";
import { STYLE } from "../town/style.js";
import { PLACES, placeOf, realmAt, REALMS } from "./realms.js";

// 一颗星球，水、陆、空都在上面。只有数据：先有的不挪，新的一件挨着同一处的长。
//   spots[i]  第 i 件事：方向（单位球面）、朝向、在第几处（side）、离地多高（lift）；afloat 是漂在水上的
//   marks     每处自己的标志（山、大树、地标、彩虹），step 是第几件事带来的
//   nodes     nodes[0] 是大树，所有的路从它出发；branches[i] 连到同一处里最近的一件，第一件连着大树
//   areas     水、陆、空各有几件，中间在哪
const MANY = 1300; // 候选的落脚点
const MOST = 500;
const POLE = 0.95; // 两极不放东西
const SHORE = 0.2; // 大海的边上空出这么宽
export const HIGH = 1.5; // 云离地多高
const FLOATS = ["sea", "swim"]; // 水上这两类有自己的岛，别的是船

const dirAt = (lon, lat) => [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
const gap = (i) => Math.min(0.7, 2.2 / Math.sqrt(i + 3)); // 第 i 样东西至少离别的多远（弧度）
const sizeOf = (count) => Math.ceil(Math.max(2.2, STYLE.spread / gap(Math.max(0, count - 1))) * 5) / 5;
// 每一处的第 1 件，和以后每 4 件，带来一个标志
const marked = (nth) => nth === 1 || nth % 4 === 0;

let ground; // 候选的落脚点只跟种子有关，算一次
function land(seed) {
  if (ground?.seed === seed) return ground;
  const random = rng(seed * 104729 + 5);
  const face = random() * 6.28;
  const homes = PLACES.map(({ at }) => dirAt(face + at[0], at[1]));
  const start = dirAt(face - 0.3, 0.02);
  const golden = Math.PI * (3 - Math.sqrt(5));
  const all = Array.from({ length: MANY }, (_, i) => {
    const z = 1 - (2 * (i + 0.5)) / MANY;
    const r = Math.sqrt(1 - z * z);
    const wob = () => (random() - 0.5) * 0.05;
    return unit([Math.cos(i * golden) * r + wob(), Math.sin(i * golden) * r + wob(), z + wob()]);
  }).filter((p) => Math.abs(p[2]) < POLE);
  // 每个落脚点归哪：大海和天空各守一圈，圈外都是陆地；-1 是岸边，谁也不占
  const turf = all.map((p) => {
    for (const [i, { realm, wide }] of PLACES.entries()) {
      if (!wide) continue;
      const far = angle(p, homes[i]);
      if (far < wide) return realm;
      if (far < wide + SHORE) return null;
    }
    return "land";
  });
  return (ground = { seed, face, homes, start, all, turf });
}

export function layout(count, items = [], seed = 1) {
  const n = Math.min(count, MOST);
  const { face, homes, start, all, turf } = land(seed);
  const room = Float32Array.from(all, (p) => angle(p, start));
  const kin = PLACES.map(() => new Float32Array(all.length).fill(9));
  const nodes = [{ x: start[0], y: start[1], z: start[2], parent: -1, lift: 0 }];
  const [branches, spots, marks] = [[], [], []];
  const nth = PLACES.map(() => 0);
  let put = 1; // 大树已经占了一处

  const find = (side) => {
    const need = gap(put++);
    const mine = realmAt(side);
    let [best, least] = [-1, Infinity];
    // 先待在自己那一片；满了才去别处，再不行就找最空的地方
    for (const pass of [0, 1]) {
      for (let k = 0; k < all.length && (pass === 0 || best < 0); k++) {
        if (room[k] < need || (pass === 0 && turf[k] !== mine)) continue;
        const far = angle(all[k], homes[side]);
        const score = nth[side] ? kin[side][k] + far * 0.4 : far;
        if (score < least) [best, least] = [k, score];
      }
      if (best >= 0) break;
    }
    if (best < 0) best = room.indexOf(Math.max(...room));
    const dir = all[best];
    for (let k = 0; k < all.length; k++) {
      const far = angle(all[k], dir);
      if (far < room[k]) room[k] = far;
      if (far < kin[side][k]) kin[side][k] = far;
    }
    return dir;
  };
  const liftOf = (side, dir) => (realmAt(side) === "air" ? HIGH + Math.sin(dir[0] * 37 + dir[2] * 23) * 0.3 : 0);

  for (let i = 0; i < n; i++) {
    const side = placeOf(items[i], i);
    const dir = find(side);
    const lift = liftOf(side, dir);
    nth[side]++;
    let parent = -1;
    spots.forEach((s, k) => {
      if (s.side === side && (parent < 0 || angle(dirOf(s), dir) < angle(dirOf(spots[parent]), dir))) parent = k;
    });
    const from = parent < 0 ? 0 : branches[parent].tip;
    const [a, low] = [dirOf(nodes[from]), nodes[from].lift];
    const steps = Math.max(4, Math.ceil(angle(a, dir) / 0.03));
    const path = [from];
    for (let k = 1; k <= steps; k++) {
      const [x, y, z] = slerp(a, dir, k / steps);
      const t = k / steps;
      path.push(nodes.push({ x, y, z, parent: path.at(-1), lift: low + (lift - low) * t * t * (3 - 2 * t) }) - 1);
    }
    branches.push({ path, tip: path.at(-1), side, from: parent, sea: realmAt(side) !== "land" });
    const afloat = realmAt(side) === "water" && !FLOATS.includes(items[i]?.key ?? "sea");
    spots.push({ ...spotAt(dir, side), lift, ...(afloat && { afloat }) });
    if (marked(nth[side])) {
      const at = find(side);
      marks.push({ ...spotAt(at, side), lift: liftOf(side, at), step: i, first: nth[side] === 1 });
    }
  }
  return { seed, face, ball: true, radius: sizeOf(put), start: spotAt(start, 0), nodes, branches, spots, marks, homes, areas: areasOf(spots, homes) };
}

export const dirOf = ({ x, y, z }) => [x, y, z];

function areasOf(spots, homes) {
  return REALMS.flatMap(({ id }, land) => {
    const items = spots.flatMap(({ side }, i) => (realmAt(side) === id ? [i] : []));
    if (!items.length) return [];
    const sides = [...new Set(items.map((i) => spots[i].side))];
    const mean = unit(sides.reduce((sum, side) => sum.map((k, q) => k + homes[side][q]), [0, 0, 0]));
    return [{ land, count: items.length, items, x: mean[0], y: mean[1], z: mean[2], lift: id === "air" ? HIGH : 0 }];
  });
}

export function route({ nodes, branches }, index) {
  return branches[index].path.map((i) => nodes[i]);
}
