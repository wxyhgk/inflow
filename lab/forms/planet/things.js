import { lantern, tree } from "../../town/parts.js";
import { Mesh } from "../../town/mesh.js";
import { cutAt, pave, stones } from "../../town/roads.js";
import { rng } from "../../algorithms/random.js";
import { howMany, people } from "../../town/people.js";
import { STYLE } from "../../town/style.js";
import { START, spot as spotAt } from "./layout.js";

// 星球上除了房子以外的东西：树、路、海上的灯、云、小人。换风格改这里。
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const place = (p, plan, lift) => [p.x, p.y, p.z].map((k) => k * (plan.radius + lift));
export const frameOf = (spot, plan) => ({ o: place(spot, plan, 0), x: spot.right, y: cross(spot.up, spot.right), z: spot.up, scale: 1 });

export function* extras(plan, piece) {
  const random = rng(plan.seed + 900);
  // 没盖房子的陆地上种树。落点固定，房子盖过来就让开
  const tries = 420;
  for (let i = 0; i < tries; i++) {
    const z = 1 - (2 * (i + 0.5)) / tries;
    const a = i * 2.39996 + random() * 0.4;
    const r = Math.sqrt(1 - z * z);
    const dir = [Math.cos(a) * r, Math.sin(a) * r, z];
    const [size, kind, r1] = [0.6 + random() * 0.45, random(), random()];
    if (random() > Math.min(1, 1.7 / plan.radius + 0.42) * STYLE.trees) continue;
    let near = 9;
    for (const s of plan.spots) near = Math.min(near, Math.acos(Math.min(1, s.x * dir[0] + s.y * dir[1] + s.z * dir[2])) * plan.radius);
    if (near > 0.62 && near < 0.8) yield piece(`tree/${i}`, frameOf(spotAt(dir), plan), (m) => tree(m, () => r1, 0, 0, size, kind));
  }
  // 空的一年：一盏灯等着
  if (!plan.spots.length)
    yield piece("start", frameOf(spotAt(START), plan), (m) => {
      for (const [x, y, size, kind] of [[-0.55, 0.3, 1.1, 0.05], [0.5, 0.42, 0.9, 0.6], [0.66, -0.2, 0.7, 0.9], [-0.35, 0.62, 0.8, 0.12]]) tree(m, () => 0.6, x, y, size, kind);
      lantern(m, 0, 0, 0.62);
      m.light(0, 0, 0.65, 1.6);
    });
}

export function roads(m, plan, only, grown, items, without) {
  const { radius } = plan;
  plan.branches.forEach((branch, i) => {
    if ((only !== null && i !== only) || i === without || !i) return;
    const path = branch.path.map((k) => plan.nodes[k]);
    const dirs = path.map((n) => [n.x, n.y, n.z]);
    const points = cutAt(dirs, grown).map((d) => d.map((k) => (k / Math.hypot(...d)) * (radius + (branch.sea ? -0.2 : 0))));
    const ups = points.map((p) => p.map((k) => k / Math.hypot(...p)));
    if (branch.sea) stones(m, points, ups, branch.side, { every: 0.26, size: 0.03, lift: 0.025, glow: 0.8 });
    else {
      pave(m, points, ups, { lift: 0.016, width: 0.09 });
      stones(m, points, ups, branch.side);
    }
  });
}

// 会动的：云、路上的小人
export function movers(plan) {
  const random = rng(plan.seed + 401);
  const { radius } = plan;
  const list = [];
  for (let i = 0; i < STYLE.clouds + 1; i++) {
    const m = new Mesh();
    const s = (0.2 + random() * 0.14) * Math.min(1.8, 0.6 + radius * 0.2);
    const a = i * 1.257 + random();
    const z = (random() - 0.5) * 1.3;
    const dir = [Math.cos(a) * Math.cos(z), Math.sin(a) * Math.cos(z), Math.sin(z)];
    m.frame({ ...frameOf(spotAt(dir), plan), o: dir.map((k) => k * (radius + 1.55)) });
    for (let k = 0; k < 5; k++) m.ball((k - 2) * 0.55 * s, (random() - 0.5) * 0.5 * s, 0, (0.62 - Math.abs(k - 2) * 0.13) * s, 0xffffff, { flat: 0.6 });
    list.push({ mesh: m, pose: (t) => ({ move: dir.map((k) => k * Math.sin(t * 0.6 + i * 1.7) * 0.05) }) });
  }
  // 走陆路的是人，两头各留出院子的地方
  const trim = Math.ceil(0.5 / radius / 0.03);
  const paths = plan.branches.filter((b, i) => i && !b.sea).map(({ path }) => path.slice(trim, -trim).map((k) => place(plan.nodes[k], plan, 0)));
  const home = plan.spots[0] ?? spotAt(START);
  const f = frameOf(home, plan);
  const around = Array.from({ length: 25 }, (_, i) => {
    const [x, y] = [Math.cos(i * 0.2618) * 0.62, Math.sin(i * 0.2618) * 0.62];
    const p = f.o.map((v, q) => v + f.x[q] * x + f.y[q] * y);
    return p.map((v) => (v / Math.hypot(...p)) * radius);
  });
  const up = (p) => p.map((k) => k / Math.hypot(...p));
  list.push(...people([around, ...paths], howMany(plan.spots.length), plan.seed, up));
  return list;
}
