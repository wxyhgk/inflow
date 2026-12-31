import assert from "node:assert/strict";
import { test } from "node:test";
import scenes from "../../../shared/scenes.json" with { type: "json" };
import { Ground as IslandGround } from "../../src/forms/island/ground.js";
import { Ground as PlanetGround } from "../../src/forms/planet/ground.js";
import { LANDS } from "../../src/forms/island/lands.js";
import { harbour, model } from "../../src/forms/island/neighbours.js";
import * as islandThings from "../../src/forms/island/things.js";
import * as planetThings from "../../src/forms/planet/things.js";
import { assemble, lightsOf } from "../../src/forms/town/assemble.js";
import { SIDES } from "../../src/forms/town/kinds.js";
import { STYLE } from "../../src/forms/town/style.js";
import { forms, read, themes } from "../registry.mjs";
import { tower } from "../../src/forms/city/towers.js";
import { Ground as WorldGround } from "../../src/forms/world/ground.js";
import * as worldThings from "../../src/forms/world/things.js";
import { setup } from "../stage/canvas.mjs";

// 地图类的形式：岛和星球。
const maps = forms.filter((form) => form.Stage);
const PARTS = { island: [IslandGround, islandThings], city: [IslandGround, { ...islandThings, build: tower }], planet: [PlanetGround, planetThings], world: [WorldGround, worldThings] };
const plain = (value) => JSON.parse(JSON.stringify(value));
const keys = scenes.map(({ key }) => key);
const things = Array.from({ length: 201 }, (_, i) => ({ id: i + 1, title: `第 ${i} 件`, key: keys[(i * 11 + (i >> 2)) % keys.length], done: i % 9 !== 5 }));

test("每种图标归一面，不多不少", () => {
  assert.deepEqual(SIDES.flatMap((side) => side.keys).sort(), [...keys].sort());
});

for (const form of maps) {
  const [Ground, parts] = PARTS[form.id];

  test(`${form.id}：已有的不挪位置，房子不相撞，地只会变大`, () => {
    for (const seed of [1, 2, 3]) {
      for (const n of [0, 1, 7, 60, 200]) {
        const [a, b] = [n, n + 1].map((count) => plain(form.layout(count, things, seed)));
        for (const key of ["nodes", "branches", "spots", "greens", "marks", "land", "links"]) if (a[key]) assert.deepEqual(b[key].slice(0, a[key].length), a[key], `${key} ${n}`);
        assert.ok(b.radius >= a.radius);
      }
      const { spots, radius, ball } = form.layout(200, things, seed);
      const near = Math.min(...spots.flatMap((a, i) => spots.slice(0, i).map((b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * (ball ? radius : 1))));
      assert.ok(near > (ball ? 1 : 0.6), `${near}`);
    }
  });

  test(`${form.id}：同一批事盖出同一座城，没有坏数`, () => {
    const make = () => assemble(parts, form.layout(60, things, 2), things.slice(0, 60));
    const city = make();
    for (const { mesh } of city) {
      assert.ok(mesh.verts.every(Number.isFinite));
      assert.ok(mesh.index.every((k) => k < mesh.colors.length));
    }
    assert.deepEqual(make().map((t) => [...t.mesh.verts]), city.map((t) => [...t.mesh.verts]));
    assert.ok(lightsOf(city.filter((t) => things[t.step]?.done === false)).length, "空地上有灯");
  });

  test(`${form.id}：一件一件长出来的地，和一次算好的是同一块`, () => {
    const step = new Ground(2);
    step.update(form.layout(30, things, 2));
    for (let n = 31; n <= 36; n++) {
      for (const grown of [0, 0.4, 1.08, 0.99]) step.update(form.layout(n, things, 2), n - 1, grown);
      step.update(form.layout(n, things, 2));
    }
    const once = new Ground(2);
    once.update(form.layout(36, things, 2));
    assert.ok(once.verts.every((v, i) => Math.abs(v - step.verts[i]) < 1e-3));
  });

  const open = async (still) => {
    const canvas = await setup({ look: themes[0].tree, form, still, size: [1200, 800], more: { seed: 1, hour: 10, weather: "clear" } });
    canvas.stage.setItems(things.slice(0, 12));
    await new Promise(setImmediate); // 图标都读好
    canvas.run(1);
    return canvas;
  };

  test(`${form.id}：点亮一块空地，楼在原地长起来，镜头看一眼再回来`, async () => {
    const { stage, run } = await open(false);
    const before = plain(stage.layout.spots);
    const waiting = stage.items.find((i) => i.done === false);
    const at = stage.items.indexOf(waiting);
    const risen = stage.setItems(stage.items.map((i) => (i === waiting ? { ...i, done: true } : i)));
    assert.equal(risen.id, waiting.id);
    assert.ok(stage.rising.has(at));
    assert.deepEqual(plain(stage.layout.spots), before);
    assert.notDeepEqual(stage.camera.goal, form.view.home(stage));
    const { goal } = stage.camera;
    stage.setItems([...stage.items]); // 又刷新了一次，镜头不被拉走
    assert.equal(stage.camera.goal, goal);
    run(8);
    assert.deepEqual(stage.camera.goal, { ...stage.camera.goal, ...form.view.home(stage) });
  });

  test(`${form.id}：减少动态效果时直接停在结果上，画完就不再画`, async () => {
    const { stage } = await open(true);
    const waiting = stage.items.find((i) => i.done === false);
    stage.setItems(stage.items.map((i) => (i === waiting ? { ...i, done: true } : i)));
    assert.equal(stage.rising.size, 0);
    for (let t = 0; t < 40; t++) stage.loop(stage.last + 50);
    const { frames } = stage;
    for (let t = 0; t < 40; t++) stage.loop(stage.last + 50);
    assert.equal(stage.frames, frames);
    assert.equal(stage.air, 0);
  });

  test(`${form.id}：楼都在让开字和按钮以后的地方，指得到`, async () => {
    const { stage, run } = await open(true);
    stage.avoid({ right: 380, bottom: 300 }, { top: 640 });
    run(0.2);
    stage.items.forEach((item, i) => {
      const lamp = stage.lampAt(i);
      if (lamp.hidden) return;
      assert.ok(lamp.x > 380 && lamp.x < 1200 && lamp.y > 40 && lamp.y < 660, `${lamp.x},${lamp.y}`);
    });
    const seen = stage.items.filter((item, i) => !stage.lampAt(i).hidden);
    const hits = seen.filter((item) => stage.point(stage.find(item.id).x, stage.find(item.id).y)?.item.id === item.id);
    assert.ok(hits.length > seen.length * 0.8);
  });
}

test("改写自别人的代码都带着许可证全文和出处", () => {
  for (const [file, licence, owner] of [["grid.js", "sylves.txt", "Adam Newgas"], ["noise.js", "simplex-noise.txt", "Jonas Wagner"]]) {
    assert.match(read(`forms/town/${file}`), new RegExp(`licenses/${licence}`));
    assert.match(read(`forms/town/licenses/${licence}`), /Permission is hereby granted/);
    assert.match(read(`forms/town/licenses/${licence}`), new RegExp(owner));
  }
});

test("每种图标归一片地，不多不少", () => {
  assert.deepEqual(LANDS.flatMap((land) => land.keys).sort(), [...keys].sort());
});

test("做的事不一样，岛的轮廓和地貌就不一样；改了类别，地面跟着换", () => {
  const { layout } = maps.find((form) => form.id === "island");
  const all = (key) => things.slice(0, 24).map((item) => ({ ...item, key }));
  const [hills, beach] = ["hike", "sea"].map((key) => layout(24, all(key), 5));
  assert.notDeepEqual(plain(hills.areas), plain(beach.areas));
  const half = layout(24, things, 5);
  assert.ok(half.areas.length > 2);
  assert.notDeepEqual(plain(half.land.map(({ x, y }) => [x, y])), plain(hills.land.map(({ x, y }) => [x, y])));
  const [changed, fresh] = [new IslandGround(5), new IslandGround(5)];
  changed.update(hills);
  changed.update(beach);
  fresh.update(beach);
  assert.ok(fresh.verts.every((v, i) => Math.abs(v - changed.verts[i]) < 1e-3));
  assert.deepEqual(fresh.tints, changed.tints);
});

test("邻岛：不碰着自己的岛，也不互相碰着；不知道类别的不分片", () => {
  const { layout } = maps.find((form) => form.id === "island");
  for (const n of [0, 3, 40, 200]) {
    const plan = layout(n, things, 4);
    const people = [30, 5, 200, 0, 12, 9].map((count, i) => ({ id: 50 + i, name: `人${i}`, tie: i ? "friend" : "couple", count, things: i ? null : things.slice(0, 30).map(({ id, key }) => ({ id, icon: key, done: true })) }));
    const list = harbour(plan, people);
    assert.equal(list.length, 5);
    list.forEach((a, i) => {
      assert.ok([a.x, a.y, a.r, ...a.bridge.flat()].every(Number.isFinite));
      if (i) assert.deepEqual(a.plan.areas, []);
      const mine = a.plan.land.map((p) => ({ x: a.x + p.x * STYLE.next.scale, y: a.y + p.y * STYLE.next.scale, r: p.r * STYLE.next.scale }));
      assert.ok(plan.land.every((q) => mine.every((p) => Math.hypot(p.x - q.x, p.y - q.y) > p.r + q.r)));
    });
    const { parts, grounds } = model(list.slice(0, 2), { Ground: IslandGround, ...islandThings });
    assert.equal(grounds.length, 2);
    assert.ok(parts.every(({ thing }) => thing.mesh.verts.every(Number.isFinite)));
  }
});

test("牌子：远看点进一片地，走近了点到的是那件事", async () => {
  const form = maps.find((one) => one.id === "island");
  const { stage, run } = await setup({ look: themes[0].tree, form, still: true, size: [390, 800], more: { seed: 1, hour: 10, signs: true } });
  stage.setItems(things.slice(0, 60));
  stage.setNeighbours([{ id: 9, name: "阿川", tie: "friend", tie_id: 3, count: 4, things: null }]);
  await new Promise(setImmediate);
  run(0.3);
  const middle = (b) => [b.x + b.w / 2, b.y + b.h / 2];
  const areas = stage.boards.filter((b) => b.area);
  assert.ok(areas.length > 2);
  assert.ok(stage.boards.some((b) => b.neighbour?.tie_id === 3));
  const { area } = stage.point(...middle(areas[0]));
  stage.visit(area);
  run(0.3);
  assert.ok(stage.near);
  const board = stage.boards.find((b) => b.item);
  assert.equal(stage.point(...middle(board)).item.id, board.item.id);
  stage.frameAll();
  run(0.3);
  assert.ok(!stage.near && stage.boards.some((b) => b.area));
});
