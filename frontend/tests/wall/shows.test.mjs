import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import esbuild from "esbuild";
import { SRC } from "../registry.mjs";

// 画法要用到主题（里面有 JSX 和 CSS），打包以后再拿来查
const { outputFiles } = await esbuild.build({
  stdin: { contents: 'export * from "./wall/shows/index.js"; export { TINTS } from "./wall/clay/colors.js";', resolveDir: SRC },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", logLevel: "silent",
  loader: { ".svg": "text", ".css": "empty" }, external: ["react", "react-dom", "@base-ui/react"],
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(' + JSON.stringify(join(SRC, "x.js")) + ");" },
});
const file = join(SRC, "../node_modules/.shows-test.mjs");
const { writeFileSync, rmSync } = await import("node:fs");
writeFileSync(file, outputFiles[0].text);
const { SHOWS, showOf, TINTS } = await import(file).finally(() => rmSync(file));

const MAC = { width: 1440, height: 900, mm: 0.2 };
const PAD = { width: 1024, height: 768, mm: 0.193 };
const PHONE = { width: 390, height: 844, mm: 0.16 };
const wallOf = (screens, more = {}) => ({
  seed: 5, epoch: 1e6, lamps: ["hike"], arranging: false, spins: [], ...more,
  devices: screens.map((s, i) => ({ id: `d${i}`, lift: 0, tint: i, thing: ["hike", "read", "cook"][i % 3], called: 1e6 - 900 + i, ...s })),
});
const ROWS = { 三块大小不同: [MAC, PAD, PHONE], 两块: [MAC, PHONE], 两台手机: [PHONE, PHONE], 五台手机: Array(5).fill(PHONE), 只有一块: [MAC] };
const at = (screen, col, row) => ({ ...screen, col, row });
const SHAPES = {
  手机在Mac上面: [at(PHONE, 0, 0), at(MAC, 0, 1)],
  两台手机上下: [at(PHONE, 0, 0), at(PHONE, 0, 1)],
  Mac在手机上面: [at(MAC, 0, 0), at(PHONE, 0, 1)],
  竖着三块: [at(PAD, 0, 0), at(MAC, 0, 1), at(PHONE, 0, 2)],
  L形: [at(PAD, 1, 0), at(MAC, 0, 0), at(PHONE, 0, 1)],
  田字: [at(PHONE, 0, 0), at(PHONE, 1, 0), at(PHONE, 1, 1), at(PHONE, 0, 1)],
  大小不一的田字: [at(MAC, 0, 0), at(PAD, 1, 0), at(PHONE, 1, 1), at(PHONE, 0, 1)],
  八块两行: [0, 1, 2, 3].map((c) => at(PHONE, c, 0)).concat([3, 2, 1, 0].map((c) => at(PHONE, c, 1))),
};
Object.assign(ROWS, SHAPES);

// 假的画笔：记下贴图和颜色，数字不对马上报错
function pen(log) {
  const gradient = { addColorStop: (at, color) => assert.ok(at >= 0 && at <= 1 && !/NaN|undefined/.test(color), `${at} ${color}`) };
  return new Proxy({}, {
    get: (_, name) => (name.startsWith("create") ? (...a) => (check(name, a), gradient) : (...a) => (check(name, a), log?.push(name))),
    set: (_, name, value) => (assert.ok(!/NaN|undefined/.test(String(value)), `${name} = ${value}`), true),
  });
  function check(name, args) {
    for (const a of args) if (typeof a === "number") assert.ok(Number.isFinite(a), `${name}(${args})`);
    if (name === "arc" || name === "ellipse") assert.ok(args[2] >= 0, `${name} 半径是负的：${args}`);
    if (name === "ellipse") assert.ok(args[3] >= 0, `${name} 半径是负的：${args}`);
  }
}
globalThis.Path2D = class { moveTo() {} lineTo() {} closePath() {} roundRect() {} };

const artist = (things, people) => ({
  model: (g, name, x, y, size) => assert.ok(Number.isFinite(x + y + size), name),
  thing: (g, icon, tint, x, y, size) => (assert.ok(icon && Number.isFinite(x + y + size)), things?.push({ icon, tint, x, y, size })),
  person: (g, tint, x, y, size) => (assert.ok(Number.isFinite(x + y + size)), people?.push({ icon: "人", tint, x, y, size })),
});
const viewOf = (seat, things, own = []) => ({ seat, own, picked: own.length ? 0 : -1, since: 0, art: artist(things, own.length ? null : things?.everyone) });
const together = SHOWS.filter((s) => s.together && !s.live);

test("七种玩法都登记了，不认识的当成长画面", () => {
  assert.deepEqual(SHOWS.map((s) => s.id), ["walk", "heart", "train", "table", "ring", "five", "rogue"]);
  assert.equal(showOf("没有").id, "walk");
  assert.equal(new Set(TINTS).size, 8);
});

for (const show of together) {
  for (const [name, row] of Object.entries(ROWS)) {
    test(`${show.name}，${name}：从点名到结束每一刻都画得出来`, () => {
      const wall = wallOf(row);
      const p = show.world(wall);
      assert.ok(p.rest > 5 && p.rest < 25, `${p.rest} 秒`);
      row.forEach((_, seat) => {
        const own = [{ id: 1, icon: "hike" }, { id: 2, icon: "read" }];
        assert.ok(p.seats[seat].homes.length >= 1);
        for (const h of p.seats[seat].homes) assert.ok(h.x > p.seats[seat].x && h.x < p.seats[seat].x + p.seats[seat].width, "楼在自己屏里");
        show.back(pen(), p, viewOf(seat, null, own));
        for (let u = -1; u <= p.rest + 1; u += 0.13) show.life(pen(), p, viewOf(seat, null, own), wall.epoch + u * 1000, wall.epoch);
        show.life(pen(), show.world(wallOf(row, { arranging: true })), viewOf(seat, null, own), wall.epoch, null);
      });
    });
  }

  test(`${show.name}：同一刻，两块屏把同一件东西画在同一个地方`, () => {
    const wall = wallOf(ROWS.三块大小不同);
    const p = show.world(wall);
    let shared = 0;
    for (let u = 0; u < p.rest; u += 0.05) {
      const [a, b, c] = [0, 1, 2].map((seat) => {
        const things = [];
        things.everyone = things; // 小人也算
        show.life(pen(), p, viewOf(seat, things), wall.epoch + u * 1000, wall.epoch);
        return things;
      });
      for (const [one, two] of [[a, b], [b, c]]) {
        for (const thing of one) {
          const same = two.filter((o) => o.tint === thing.tint && o.icon === thing.icon && Math.abs(o.x - thing.x) < 4);
          if (same.length) shared++;
          for (const o of same) assert.ok(Math.hypot(o.x - thing.x, o.y - thing.y) < 1e-6 && o.size === thing.size, `${u}`);
        }
      }
    }
    assert.ok(shared > 0, "总有东西跨过边框");
  });

  test(`${show.name}：别人的楼只出现点过的那一件，停稳以后不再变`, () => {
    const wall = wallOf(ROWS.三块大小不同);
    const p = show.world(wall);
    const shot = (u) => {
      const things = [];
      show.life(pen(), p, viewOf(1, things), wall.epoch + u * 1000, wall.epoch);
      return things;
    };
    for (let u = 0; u < p.rest; u += 0.1) for (const { icon, tint } of shot(u)) assert.equal(icon, wall.devices[tint].thing);
    const round = (things) => things.map((o) => [o.icon, o.x.toFixed(2), o.y.toFixed(2), o.size.toFixed(2)]);
    assert.deepEqual(round(shot(p.rest)), round(shot(p.rest + 30)));
    assert.ok(show.still(p) < p.rest);
    for (const i of [0, 1, 2]) assert.ok(show.kept(p, i).length && show.kept(p, i).every((one) => one.tint !== undefined));
  });
}

test("火车有快有慢：到站慢，路上快；每件楼先装车再送到", () => {
  const p = showOf("train").world(wallOf(ROWS.三块大小不同));
  const speeds = Array.from({ length: 200 }, (_, i) => (p.line.head(((i + 1) / 200) * p.line.long) - p.line.head((i / 200) * p.line.long)));
  assert.ok(speeds.every((v) => v >= 0));
  const middle = speeds.slice(10, 180);
  assert.ok(Math.max(...middle) > 3 * Math.min(...middle));
  for (const s of p.seats) for (const { from, at } of s.gifts) assert.ok(from.loaded < at && at < p.line.long);
});

test("圆桌停下时每人面前正好有一道菜；拨得太晚不算", () => {
  const wall = wallOf(ROWS.三块大小不同);
  const table = showOf("table");
  const p = table.world(wall);
  assert.deepEqual(p.seats.map((s) => p.giver(s.i).i), [2, 0, 1]);
  const again = table.world({ ...wall, spins: [{ by: 1, at: wall.epoch + 5000 }] });
  assert.deepEqual(again.seats.map((s) => again.giver(s.i).i), [1, 2, 0]);
  assert.equal(table.world({ ...wall, spins: [{ by: 1, at: wall.epoch + 60000 }] }).rest, p.rest);
  for (let u = 0; u < 6; u += 0.01) assert.ok(p.place(u + 0.01) > p.place(u), "菜不会倒着走");
});

test("上下摆：小人每块屏都走到，路上不会突然跳开", () => {
  for (const [name, row] of Object.entries(SHAPES)) {
    const p = showOf("walk").world(wallOf(row, { lamps: Array(20).fill("hike") }));
    const seen = new Set();
    for (let far = -30; far < p.way.long + 30; far += 1) {
      const [a, b] = [p.way.at(far), p.way.at(far + 1)];
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 6, `${name} ${far}`);
      p.seats.forEach((s, i) => a.x > s.x && a.x < s.x + s.width && a.y > s.lift && a.y < s.lift + s.height && seen.add(i));
    }
    assert.equal(seen.size, row.length, name);
    row.forEach((_, seat) => showOf("walk").life(pen(), p, { seat, h: 800, images: new Map() }, 5000, 0));
    for (const lamp of p.lamps) assert.ok(Number.isFinite(lamp.x + lamp.y + lamp.at));
  }
});

test("上下摆：火车经过每块屏的正中，一颗心正好在缝上", () => {
  for (const [name, row] of Object.entries(SHAPES)) {
    const p = showOf("train").world(wallOf(row));
    p.seats.forEach((s) => assert.ok(Math.hypot(s.stop.x - s.cx, s.stop.y - s.mid) < 12, name));
    assert.ok(p.track.edges.every((v, i, all) => !i || v > all[i - 1]), name);
    for (let s = 0; s < p.track.long; s += 1) assert.ok(Math.hypot(p.track.at(s).x - p.track.at(s + 1).x, p.track.at(s).y - p.track.at(s + 1).y) < 1.01);
  }
  const heart = showOf("heart").world(wallOf(SHAPES.两台手机上下));
  assert.equal(heart.cy, (heart.seats[0].foot + heart.seats[1].top) / 2);
  assert.equal(heart.cx, heart.seats[0].cx);
  assert.ok(heart.seats[0].piece.every(([, y]) => y < heart.cy + 1e-6) && heart.seats[1].piece.every(([, y]) => y > heart.cy - 1e-6), "上下各半");
});

test("一颗心跨满所有屏：几块、怎么摆，每块屏都有一块心", () => {
  for (const [name, row] of Object.entries(ROWS)) {
    const p = showOf("heart").world(wallOf(row));
    for (const s of p.seats) {
      assert.ok(s.inside, name);
      const here = p.heart.concat(s.spots).some(([x, y]) => x > s.x && x < s.x + s.width && y > s.top && y < s.foot);
      assert.ok(here, `${name} 第 ${s.i + 1} 块`);
      for (const [x, y] of s.spots) assert.ok(Number.isFinite(x + y));
    }
  }
});

test("五子棋：每块屏都有格子，隔着边框也接着数；点得准才算", () => {
  const five = showOf("five");
  const sides = [0, 1].map((tint) => ({ id: `d${tint}`, tint, thing: "hike" }));
  for (const [name, row] of Object.entries(ROWS)) {
    const wall = wallOf(row, { game: { sides, stones: [], won: null } });
    const p = five.world(wall);
    const all = [...p.cells.values()];
    assert.equal(p.rest, Infinity);
    p.seats.forEach((s) => {
      const mine = all.filter((q) => q.seat === s.i);
      assert.ok(mine.length >= 20, `${name} 第 ${s.i + 1} 块只有 ${mine.length} 格`);
      const { c, r, x, y } = mine[7];
      assert.deepEqual(five.touch(p, { x: x + 2, y: y - 2 }, s.i), { c, r, n: 0 });
      const taken = five.world(wallOf(row, { game: { sides, stones: [{ c, r, at: 1e6 }], won: null } }));
      assert.ok(!five.touch(taken, { x, y }, s.i), "有子的地方不能再下");
    });
    const cells = [0, 1, 2, 3, 4].map((k) => [k, 2]);
    const stones = cells.flatMap(([c, r]) => [{ c, r, at: 1e6 }, { c, r: r + 3, at: 1e6 + 300 }]).slice(0, 9);
    const done = five.world(wallOf(row, { game: { sides, stones, won: { side: 0, cells, at: 1e6 + 900 } } }));
    row.forEach((_, seat) => {
      five.back(pen(), done, viewOf(seat));
      for (let u = -1; u < done.rest + 1; u += 0.2) five.life(pen(), done, { ...viewOf(seat), images: new Map() }, 1e6 + u * 1000, 1e6);
    });
  }
  const [a, b] = five.world(wallOf(ROWS.两台手机, { game: { sides, stones: [], won: null } })).seats;
  const cells = [...five.world(wallOf(ROWS.两台手机)).cells.values()];
  assert.equal(Math.max(...cells.filter((q) => q.seat === a.i).map((q) => q.c)) + 1, Math.min(...cells.filter((q) => q.seat === b.i).map((q) => q.c)));
});
