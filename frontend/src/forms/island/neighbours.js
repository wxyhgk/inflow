import { assemble, lightsOf } from "../town/assemble.js";
import { WATER } from "../town/ground.js";
import { Mesh } from "../town/mesh.js";
import { PAINT } from "../town/parts.js";
import { people } from "../town/people.js";
import { STYLE } from "../town/style.js";
import { layout, TOWARD } from "./layout.js";

// 认识的人是远处的邻岛，一人一座，用桥连着。
//   neighbours[i] = { id, name, tie: friend | couple | family, count, things: [{ id, icon, done }] | null }
// 普通连接不知道做过什么（things 是 null），岛上只有件数对应的房子，看不出类别。
const { next: N } = STYLE;
const UP = [0, 0, 1];
const BACK = Math.atan2(-TOWARD[1], -TOWARD[0]);

// 朝 d 方向最靠外的岸
const shoreOf = (land, [dx, dy]) => land.reduce((best, p) => {
  const ahead = p.x * dx + p.y * dy + p.r - Math.abs(p.x * dy - p.y * dx) * 0.7;
  return ahead > best.ahead ? { ahead, x: p.x + dx * p.r * 0.55, y: p.y + dy * p.r * 0.55 } : best;
}, { ahead: -Infinity });

const apart = (a, b, gap) => a.every((p) => b.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > p.r + q.r + gap));

export function harbour(plan, neighbours) {
  const taken = [plan.land];
  return neighbours.slice(0, N.slots.length).map((one, i) => {
    const stuff = one.things
      ? one.things.slice(0, N.most).map(({ id, icon, done }) => ({ id, key: icon, done, title: "" }))
      : Array.from({ length: Math.min(N.most, one.count) }, (_, k) => ({ id: k + 1, key: null, done: true, title: "" }));
    const theirs = layout(stuff.length, stuff, one.id);
    const a = BACK + (N.slots[i] * Math.PI) / 180;
    const d = [Math.cos(a), Math.sin(a)];
    const from = shoreOf(plan.land, d);
    const to = shoreOf(theirs.land, d.map((k) => -k));
    // 桥先按最短的来，碰到别的岛就往外挪
    let [x, y, land] = [0, 0, []];
    for (let gap = N.gap; gap < N.gap + 30; gap += 0.8) {
      [x, y] = [from.x + d[0] * gap - to.x * N.scale, from.y + d[1] * gap - to.y * N.scale];
      land = theirs.land.map((p) => ({ x: x + p.x * N.scale, y: y + p.y * N.scale, r: p.r * N.scale }));
      if (taken.every((other) => apart(other, land, 0.9))) break;
    }
    taken.push(land);
    return {
      ...one, plan: theirs, stuff, x, y, r: theirs.bounds.r * N.scale, high: 1.5, color: N.dot[one.tie],
      bridge: [[from.x, from.y], [x + to.x * N.scale, y + to.y * N.scale]],
    };
  });
}

const STEPS = 16;
const archOf = ([a, b]) => Array.from({ length: STEPS + 1 }, (_, i) => {
  const t = i / STEPS;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0.05 + Math.sin(t * Math.PI) * N.arch];
});

function bridge(m, one) {
  const path = archOf(one.bridge);
  const [a, b] = one.bridge;
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const side = [(b[1] - a[1]) / long, (a[0] - b[0]) / long];
  const rail = N.rail[one.tie];
  const at = (p, out, up) => [p[0] + side[0] * out, p[1] + side[1] * out, p[2] + up];
  for (let i = 0; i < STEPS; i++) {
    const [p, q] = [path[i], path[i + 1]];
    m.slab([at(p, -N.wide, 0), at(p, N.wide, 0), at(q, N.wide, 0), at(q, -N.wide, 0)], 0.07, i % 2 ? N.plank[0] : N.plank[1]);
    for (const s of [-1, 1]) {
      const out = s * N.wide;
      m.slab([at(p, out - 0.025, 0.24), at(p, out + 0.025, 0.24), at(q, out + 0.025, 0.24), at(q, out - 0.025, 0.24)], 0.045, rail);
      if (i % 2 === 0) m.post(...at(p, out, 0).slice(0, 2), 0.022, p[2] - 0.02, p[2] + 0.24, PAINT.white, 5);
    }
    if (i % 5 === 0 || i === STEPS - 1) {
      const [x, y, z] = at(p, N.wide, 0.24);
      m.ball(x, y, z + 0.06, 0.055, [0xffe2a0, 1], { rows: 5, sides: 8 });
      m.light(x, y, z + 0.06, 0.8);
    }
  }
  return m.done();
}

// 都画出来要的东西：岛上的和桥合成一批三角形，每座岛一块地面。岛按 scale 缩小，放在远处
// shape 是形式自己的 { Ground, frameOf, extras… }：邻岛和自己的岛是同一种样子
export function model(list, { Ground, ...things }) {
  const drop = WATER * (1 - N.scale); // 缩小以后，水面还在同一高度
  const parts = [];
  const grounds = [];
  const lights = [];
  const movers = [];
  list.forEach((one, i) => {
    const place = { spin: [N.scale, 0, 0, 0, N.scale, 0, 0, 0, N.scale], move: [one.x, one.y, drop], quiet: true };
    const all = assemble(things, one.plan, one.stuff);
    all.forEach((thing) => parts.push({ thing, place }));
    for (const [x, y, z, size, color] of lightsOf(all)) lights.push([one.x + x * N.scale, one.y + y * N.scale, drop + z * N.scale, size * N.scale, color]);
    const deck = bridge(new Mesh(), one);
    parts.push({ thing: { mesh: deck }, place: {} });
    lights.push(...deck.lights);
    movers.push(...people([archOf(one.bridge)], 1, one.id + i, () => UP));

    const ground = new Ground(one.id);
    ground.update(one.plan);
    const verts = Float32Array.from(ground.verts);
    for (let k = 0; k < verts.length; k += 7) {
      verts[k] = one.x + verts[k] * N.scale;
      verts[k + 1] = one.y + verts[k + 1] * N.scale;
      verts[k + 2] = drop + verts[k + 2] * N.scale;
    }
    grounds.push({ verts, index: ground.index, tints: ground.tints });
  });
  return { parts, grounds, lights, movers };
}
