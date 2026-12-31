// node lab/check.mjs：形式的前缀规则、随机的重复性、三角剖分、殖民、配对、两座城。
import assert from "node:assert/strict";
import { matchClouds } from "./algorithms/cloud.js";
import { colonize } from "./algorithms/colonize.js";
import Delaunator from "./algorithms/delaunator.js";
import { createNoise3D } from "./algorithms/noise.js";
import { rng, seedOf } from "./algorithms/random.js";
import { ATTRACTORS, orbit } from "./algorithms/attractors.js";
import { Ruffle } from "./algorithms/ruffle.js";
import { readFileSync } from "node:fs";
import { Ground as IslandGround } from "./forms/island/ground.js";
import { Ground as PlanetGround } from "./forms/planet/ground.js";
import * as island from "./forms/island/layout.js";
import * as planet from "./forms/planet/layout.js";
import { model, plan } from "./town/core.js";
import { SIDES } from "./town/kinds.js";
import mycelium from "./forms/mycelium/index.js";

const plain = (value) => JSON.parse(JSON.stringify(value));
for (let n = 0; n < 60; n++) {
  const [a, b] = [plain(mycelium.layout(n)), plain(mycelium.layout(n + 1))];
  for (const key of ["nodes", "branches", "spots"]) assert.deepEqual(b[key].slice(0, a[key].length), a[key], `${key} ${n}`);
  assert.equal(b.spots.length, n + 1);
  const route = mycelium.route(b, n);
  assert.deepEqual([route[0].x, route[0].y], [0, 0]);
  assert.deepEqual(plain(route.at(-1)), b.spots[n]);
  for (let i = 1; i < route.length; i++) assert.ok(Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y) < 0.06, "路不能跳");
}
assert.equal(rng(seedOf({ title: "看海" }))(), rng(seedOf({ title: "看海" }))());
assert.notEqual(seedOf({ title: "看海" }), seedOf({ title: "看山" }));
const noise = createNoise3D(rng(1));
for (let i = 0; i < 2000; i++) assert.ok(Math.abs(noise(i * 0.37, i * 0.11, i * 0.05)) <= 1);

const random = rng(3);
const points = Float64Array.from({ length: 400 }, () => random());
const { triangles, hull } = new Delaunator(points);
const area = (ids) => ids.reduce((sum, id, i) => sum + points[id * 2] * points[ids[(i + 1) % ids.length] * 2 + 1] - points[ids[(i + 1) % ids.length] * 2] * points[id * 2 + 1], 0) / 2;
let total = 0;
for (let i = 0; i < triangles.length; i += 3) total += Math.abs(area([...triangles.subarray(i, i + 3)]));
assert.ok(Math.abs(total - Math.abs(area([...hull]))) < 1e-9, "三角形正好铺满外轮廓");

const cloud = (n) => Float32Array.from({ length: n * 2 }, () => random() * 900);
const [from, to] = [cloud(5000), cloud(5000)];
const match = matchClouds(from, to);
assert.equal(new Set(match).size, 5000, "一个目标只给一个点");
const travel = (pick) => { let sum = 0; for (let i = 0; i < 5000; i++) sum += Math.hypot(from[i * 2] - to[pick(i) * 2], from[i * 2 + 1] - to[pick(i) * 2 + 1]); return sum / 5000; };
assert.ok(travel((i) => match[i]) < travel((i) => i) / 5, "比随便配对近得多");

const colony = colonize([{ x: 0, y: 0, birth: 0 }], Array.from({ length: 300 }, () => ({ x: random() - 0.5, y: random() })), { step: 0.02, sight: 0.5, kill: 0.03, rounds: 80, most: 2000 });
for (let i = 0; i <= 60; i++) colony.grow(i / 60);
const { nodes } = colony;
assert.ok(nodes.length > 100 && nodes.every((n, i) => n.parent < i && Number.isFinite(n.x)));
for (const kind of ATTRACTORS) {
  const p = orbit(kind, 3000);
  for (let i = 0; i < 3000 * 3; i += 3) for (let k = 0; k < 400; k++) kind.step(p, i, kind.h * 0.6);
  assert.ok(p.every(Number.isFinite), `${kind.id} 不发散`);
}
const ruffle = new Ruffle(rng(5));
for (let i = 0; i < 84; i++) ruffle.step(7);
assert.equal(ruffle.outline().length, ruffle.count * 2);
assert.ok(ruffle.outline().every(Number.isFinite) && ruffle.count > 550);

// 两座城：已有的不挪位置，房子不相撞，三角形没有坏数，每种图标都有归属
const scenes = JSON.parse(readFileSync(new URL("../shared/scenes.json", import.meta.url)));
const keys = scenes.map(({ key }) => key);
assert.deepEqual(SIDES.flatMap((s) => s.keys).toSorted(), keys.toSorted(), "每种图标归一面，不多不少");
const things = Array.from({ length: 201 }, (_, i) => ({ id: i, key: keys[(i * 11 + (i >> 2)) % keys.length], done: i % 9 !== 5 }));
for (const [name, form] of Object.entries({ island, planet }))
  for (const seed of [1, 2, 3]) {
    for (const n of [0, 1, 2, 7, 23, 60, 131, 200]) {
      const [a, b] = [plain(form.layout(n, things, seed)), plain(form.layout(n + 1, things, seed))];
      for (const key of ["nodes", "branches", "spots", "greens", "land", "links"]) if (a[key]) assert.deepEqual(b[key].slice(0, a[key].length), a[key], `${name} ${key} ${n}`);
      assert.ok(b.radius >= a.radius);
      const route = form.route(b, n);
      assert.ok(Math.hypot(route.at(-1).x - b.spots[n].x, route.at(-1).y - b.spots[n].y) < 1e-9, "路通到地块");
    }
    const { spots, radius, ball } = form.layout(200, things, seed);
    assert.equal(spots.length, 200);
    const near = Math.min(...spots.flatMap((a, i) => spots.slice(0, i).map((b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * (ball ? radius : 1))));
    assert.ok(near > (ball ? 1 : 0.6), `${name} 房子不相撞 ${near}`);
  }
for (const name of ["island", "planet"]) {
  const m = model(name, things.slice(0, 60), 2);
  assert.ok(m.positions.every(Number.isFinite) && m.normals.every(Number.isFinite) && m.ground.positions.every(Number.isFinite));
  assert.ok(m.indices.every((k) => k < m.positions.length / 3));
  assert.deepEqual(model(name, things.slice(0, 60), 2).positions, m.positions, "同一批事盖出同一座城");
  assert.doesNotThrow(() => JSON.stringify(plan(name, things.slice(0, 60), 2)));
}
// 一件一件长出来的地，和一次算好的地，是同一块
for (const [name, Ground] of [["island", IslandGround], ["planet", PlanetGround]]) {
  const form = { island, planet }[name];
  const step = new Ground(2);
  step.update(form.layout(30, things, 2));
  for (let n = 31; n <= 40; n++) {
    for (const grown of [0, 0.4, 1.08, 0.99]) step.update(form.layout(n, things, 2), n - 1, grown);
    step.update(form.layout(n, things, 2));
  }
  const once = new Ground(2);
  once.update(form.layout(40, things, 2));
  assert.ok(once.verts.every((v, i) => Math.abs(v - step.verts[i]) < 1e-3), `${name} 地面一致`);
}
console.log("全部通过");
