import assert from "node:assert/strict";
import { test } from "node:test";
import scenes from "../../../shared/scenes.json" with { type: "json" };
import { WATER } from "../../src/forms/town/ground.js";
import { galaxy, harbour, starsOf } from "../../src/forms/world/galaxy.js";
import { Ground } from "../../src/forms/world/ground.js";
import world from "../../src/forms/world/index.js";
import { PLACES, realmAt, realmOf } from "../../src/forms/world/realms.js";
import { STOPS, view } from "../../src/forms/world/view.js";
import { themes } from "../registry.mjs";
import { setup } from "../stage/canvas.mjs";

const keys = scenes.map(({ key }) => key);
const things = Array.from({ length: 200 }, (_, i) => ({ id: i + 1, title: `第 ${i} 件`, key: keys[(i * 11 + (i >> 2)) % keys.length], done: i % 9 !== 5 }));
const people = [["couple", 30], ["family", 5], ["friend", 0], ["friend", 200]].map(([tie, count], i) => ({ id: 50 + i, name: `人${i}`, tie, tie_id: i, count, things: null }));

test("每一类事落在水、陆、空的哪一处，不多不少", () => {
  assert.deepEqual(PLACES.flatMap((place) => place.keys).sort(), [...keys].sort());
  const water = ["sea", "swim"];
  const air = ["skydive", "stars"];
  for (const key of keys) assert.equal(realmOf({ key, title: "" }), water.includes(key) ? "water" : air.includes(key) ? "air" : "land", key);
});

test("类别表认不出的，看原话；认得出的不改", () => {
  const cases = [["坐船去了鼓浪屿", "sprout", "water"], ["第一次坐飞机", "sprout", "air"], ["坐飞机去旅行", "trip", "air"], ["放了一下午风筝", "sprout", "air"], ["一个人去旅行", "trip", "land"], ["在飞机上读完一本书", "read", "land"]];
  for (const [title, key, realm] of cases) assert.equal(realmOf({ title, key }), realm, title);
});

test("事情落在自己那一片：云在天上，海里的不连着大陆", () => {
  const { spots, areas, marks } = world.layout(60, things, 3);
  spots.forEach((spot, i) => {
    assert.equal(realmAt(spot.side), realmOf(things[i], i));
    assert.equal(spot.lift > 1, realmAt(spot.side) === "air");
  });
  assert.equal(areas.length, 3);
  assert.equal(areas.reduce((sum, area) => sum + area.count, 0), 60);
  assert.equal(new Set(marks.filter((m) => m.first).map((m) => m.side)).size, PLACES.length, "每一处都有自己的标志");
  assert.ok(WATER < 0);
});

const open = async (count, size = [1280, 800], still = true) => {
  const seen = [];
  const { stage, run } = await setup({ look: themes[0].tree, form: world, still, size, more: { seed: 1, hour: 10, weather: "clear", signs: true, onLevel: (at) => seen.push(at) } });
  stage.setItems(things.slice(0, count));
  stage.setNeighbours(people);
  await new Promise(setImmediate);
  run(0.2);
  return { stage, run, seen };
};

for (const count of [0, 1, 60, 200])
  for (const size of [[1280, 800], [390, 844]])
    test(`${count} 件、${size[0]} 宽：从银河一路放大到一件事，每一步都更近，不跳、不回头`, async () => {
      const { stage } = await open(count, size);
      const spot = stage.layout.spots.at(-1) ?? stage.layout.start;
      const [far, home, region, one] = stage.stops();
      assert.ok(far > home * 1.5 && home > region * 1.1 && region > one * 1.1, `${[far, home, region, one]}`);
      const { camera } = stage;
      const steps = 600;
      let last = null;
      for (let i = 0; i <= steps; i++) {
        const dist = far * (one / far) ** (i / steps);
        camera.goal = { ...view.over(stage, spot, dist), yaw: Math.atan2(spot.y, spot.x), pitch: Math.asin(spot.z) };
        view.bound(stage, camera.goal);
        camera.jump();
        camera.lens(...size, stage.middle);
        assert.ok([...camera.view.matrix].every(Number.isFinite));
        const at = camera.project(world.stand(spot, stage.layout, 0.4));
        if (last) {
          assert.ok(at.k > last.k * 0.9999, `第 ${i} 步变小了：${last.k} → ${at.k}`);
          assert.ok(at.k < last.k * 1.04, `第 ${i} 步跳了：${last.k} → ${at.k}`);
          assert.ok(Math.hypot(at.x - last.x, at.y - last.y) < 16, `第 ${i} 步挪了 ${Math.hypot(at.x - last.x, at.y - last.y)}`);
        }
        last = at;
      }
      assert.ok(Math.hypot(last.x - stage.middle.x, last.y - stage.middle.y) < Math.min(...size) * 0.2, "停在这件事面前");
      assert.ok(last.k > 90, "看得清");
      assert.equal(stage.form.hidden(spot, stage), false);
    });

test("加减号一站一站走：银河、星球、近处、一件事，再原路回来", async () => {
  const { stage, run, seen } = await open(40);
  assert.equal(stage.stop(), 1);
  const path = ["out", "in", "in", "in", "in", "out", "out", "out"].map((way) => {
    stage.travel(way);
    run(0.2);
    return stage.stop();
  });
  assert.deepEqual(path, [0, 1, 2, 3, 3, 2, 1, 0]);
  assert.equal(seen.at(-1), 0);
  assert.equal(STOPS.length, 4);
  assert.ok(stage.space > 0.95);
});

test("自己飞过去：弹簧停得住，几乎不过头", async () => {
  const { stage, run } = await open(40, [1280, 800], false);
  run(1);
  stage.travel("in");
  stage.travel("in");
  const least = stage.camera.goal.dist;
  let low = Infinity;
  for (let i = 0; i < 100; i++) {
    run(0.04);
    low = Math.min(low, stage.camera.now.dist);
  }
  assert.ok(low > least * 0.93, `${low} ${least}`);
  assert.equal(stage.camera.now.dist, least);
});

test("滚轮：手指底下的那一点还在手指底下，滚到底停在一件事面前，再滚才算点开", async () => {
  const { stage, run } = await open(40);
  const edges = [];
  stage.onEdge = (way) => edges.push(way);
  const [x, y] = [stage.middle.x + 60, stage.middle.y - 40];
  let now = performance.now() + 2000;
  for (let i = 0; i < 6; i++) {
    const held = stage.touch(stage.camera.goal, x, y);
    stage.zoom(1.08, x, y, (now += 16));
    const p = stage.camera.project(held, stage.see(stage.camera.goal));
    assert.ok(Math.hypot(p.x - x, p.y - y) < 12, `${Math.hypot(p.x - x, p.y - y)}`);
  }
  for (let i = 0; i < 60; i++) stage.zoom(1.08, x, y, (now += 16));
  run(0.2);
  assert.ok(edges.includes("in"));
  const near = view.nearest(stage, stage.camera.goal);
  const at = stage.camera.project(world.stand(near, stage.layout, 0.3));
  assert.ok(Math.hypot(at.x - stage.middle.x, at.y - stage.middle.y) < 90);
  assert.equal(stage.point(at.x, at.y)?.item.id, stage.items[stage.layout.spots.indexOf(near)].id);
});

test("银河里：在一起的人最近，谁也不压着谁，点得到；没有认识的人也照常", async () => {
  for (const size of [[1280, 800], [390, 844]]) {
    const { stage, run } = await open(40, size);
    stage.travel("out");
    run(0.3);
    const spots = stage.harbour.map((one) => ({ ...one.where(stage), one }));
    const far = ({ x, y }) => Math.hypot(x - stage.middle.x, y - stage.middle.y);
    assert.ok(far(spots[0]) < Math.min(...spots.slice(1).map(far)));
    const me = stage.camera.project([0, 0, 0]).k * stage.layout.radius;
    spots.forEach((a, i) => {
      assert.ok(a.x - a.r > 0 && a.x + a.r < size[0] && a.y - a.r > 0 && a.y + a.r < size[1], `${a.one.name} 在画面外`);
      assert.ok(far(a) > me + a.r, `${a.one.name} 压着自己`);
      spots.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r, "撞在一起"));
      assert.equal(stage.point(a.x, a.y).neighbour.id, a.one.id);
    });
    stage.visit(stage.point(stage.middle.x, stage.middle.y).area);
    run(0.3);
    assert.equal(stage.stop(), 1);
    stage.setNeighbours([]);
    stage.travel("out");
    run(0.3);
    assert.deepEqual(stage.harbour, []);
  }
  assert.deepEqual(harbour({}, []), []);
  assert.equal(typeof galaxy.draw, "function");
});

test("银河里每件做成的事一颗星，历年的都在；添一件，别的不动", () => {
  const many = Array.from({ length: 30 }, (_, k) => ({ id: k, done: k % 3 !== 0, doneAt: `${2022 + (k % 4)}-05-01` }));
  const stars = starsOf(many);
  assert.equal(stars.length, 20);
  assert.deepEqual(starsOf([...many, { id: 99, done: true }]).slice(0, 20), stars);
  assert.equal(starsOf([]).length, 0);
});

for (const size of [[1280, 800], [390, 844]])
  test(`${size[0]} 宽：走近了看得到名字，不超过七块；整颗星球上只写三片`, async () => {
    const { stage, run } = await open(30, size);
    run(0.2);
    assert.ok(stage.boards.every((board) => board.area));
    stage.travel("in");
    run(2);
    const named = stage.boards.filter((board) => board.item);
    assert.ok(named.length >= 2 && named.length <= 7, `${named.length}`);
  });

test("陆上没有泛白的浅水洼，海还在", () => {
  for (const count of [0, 12, 30, 200]) {
    const ground = new Ground(1);
    ground.update(world.layout(count, things, 1));
    const { verts } = ground;
    const deep = Array.from({ length: ground.count }, (_, k) => verts[k * 7 + 6]);
    assert.ok(deep.filter((f) => f < -0.6).length > ground.count * 0.05, `${count} 件时没有海`);
    for (const k of ground.dry) assert.ok(deep[k] > 0.08);
    const t = performance.now();
    ground.puddles();
    assert.ok(performance.now() - t < 200);
  }
});

test("一放大缩小，刚才指着的名字就收掉", async () => {
  const { stage } = await open(24, [1280, 800], false);
  for (const go of [() => stage.zoom(1.1), () => stage.travel("in"), () => stage.travel("out")]) {
    stage.hover = stage.pointed = {};
    go();
    assert.ok(!stage.hover && !stage.pointed);
  }
});

test("长到一半点一下跳过：和演完停在同一个样子", async () => {
  for (const at of [0.3, 1.5, 3.2, 4.4, 5]) {
    const { stage, run } = await open(40, [1280, 800], false);
    run(1);
    stage.travel("out"); // 从最远处说一件，也要能回到整颗星球
    run(1);
    const item = { id: "new-1", title: "第一次坐飞机", key: "sprout" };
    stage.hold(6);
    stage.hear("第一次坐飞机");
    stage.release(item);
    await null;
    run(at);
    stage.finish();
    assert.equal(stage.show, null);
    assert.equal(stage.items.at(-1).id, "new-1");
    run(5);
    const { spots } = stage.layout;
    assert.equal(spots.length, 41);
    assert.equal(realmAt(spots[40].side), "air");
    assert.equal(stage.stop(), 1);
    assert.ok(Math.abs(stage.camera.now.dist - view.home(stage).dist) < 0.05);
    assert.ok(!stage.near && !stage.space && !stage.rising.size);
    assert.deepEqual(spots.slice(0, 40), world.layout(40, stage.items, 1).spots);
  }
});
