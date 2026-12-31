import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import esbuild from "esbuild";
import { SRC } from "../registry.mjs";

// 只看圈的几何：手拉手有没有断、过缝接不接得上、停下时谁在谁面前
const { outputFiles } = await esbuild.build({
  stdin: { contents: 'export * from "./wall/shows/ring.js";', resolveDir: SRC },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", logLevel: "silent",
  loader: { ".svg": "text", ".css": "empty" }, external: ["react", "react-dom", "@base-ui/react"],
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(' + JSON.stringify(join(SRC, "x.js")) + ");" },
});
const file = join(SRC, "../node_modules/.ring-test.mjs");
const { writeFileSync, rmSync } = await import("node:fs");
writeFileSync(file, outputFiles[0].text);
const ring = await import(file).finally(() => rmSync(file));

globalThis.Path2D = class { moveTo() {} lineTo() {} closePath() {} };

const MAC = { width: 1440, height: 900, mm: 0.2 };
const PAD = { width: 1024, height: 768, mm: 0.193 };
const PHONE = { width: 390, height: 844, mm: 0.16 };
const row = (...screens) => screens.map((s, col) => ({ ...s, col, row: 0 }));
const at = (s, col, row) => ({ ...s, col, row });
const LAYS = {
  一排两块: row(MAC, PHONE), 两台手机: row(PHONE, PHONE), 一排三块: row(MAC, PAD, PHONE), 一排四块: row(PHONE, MAC, PHONE, PAD),
  一排五块: row(...Array(5).fill(PHONE)), 一排六块: row(PHONE, PAD, MAC, PAD, PHONE, PHONE),
  上下两块: [at(PAD, 0, 0), at(PAD, 0, 1)], 二乘二: [at(PAD, 0, 0), at(PAD, 1, 0), at(PAD, 1, 1), at(PAD, 0, 1)],
  L形: [at(PAD, 0, 0), at(PAD, 0, 1), at(PHONE, 1, 1)], 二乘三: [0, 1, 2].flatMap((c) => [at(PHONE, c, 0), at(PHONE, c, 1)]),
};
const worldOf = (screens) => ring.world({
  seed: 5, epoch: 0, lamps: [], spins: [], arranging: false,
  devices: screens.map((s, i) => ({ id: `d${i}`, lift: 0, tint: i, thing: "hike", called: 1, ...s })),
});
const TAU = Math.PI * 2;
const inside = (s, [x, y], edge = 0) => x > s.x + edge && x < s.x + s.width - edge && y > s.top + edge && y < s.foot - edge;

for (const [name, screens] of Object.entries(LAYS)) {
  test(`${name}：圈一直是连着的，停下时面前是朋友`, () => {
    const p = worldOf(screens);
    const most = Math.max(p.width, p.deep - p.high) * 0.035; // 一帧最多走多远
    let before = null;
    for (let u = 0; u < p.rest; u += 1 / 60) {
      const { units, links, wide } = ring.chain(p, u);
      // 一段接一段，绕回来正好一圈
      const around = units.reduce((sum, one, i) => sum + (links[i].to - links[i].from) + (one.right - one.left), 0);
      assert.ok(Math.abs(around - TAU) < 1e-9, `${u} ${around}`);
      links.forEach((link, i) => {
        assert.ok(link.to > link.from, `第 ${u.toFixed(2)} 秒，第 ${i} 段拧过去了`);
        // 整段彩带处处连着：缝在哪儿都不会断
        let last = ring.ribbon(p, link, wide, 0, u, 1);
        for (let f = 0.01; f <= 1.0001; f += 0.01) {
          const next = ring.ribbon(p, link, wide, f, u, 1);
          assert.ok(Math.hypot(next[0] - last[0], next[1] - last[1]) < most, `第 ${u.toFixed(2)} 秒断开了`);
          last = next;
        }
      });
      const now = units.map((one) => ring.spot(p, one.a, wide));
      if (before) now.forEach(([x, y], i) => assert.ok(Math.hypot(x - before[i][0], y - before[i][1]) < most, `第 ${u.toFixed(2)} 秒跳了一下`));
      before = now;
    }

    // 每块屏里都看得到圈
    const track = Array.from({ length: 400 }, (_, i) => ring.spot(p, (i / 400) * TAU));
    p.seats.forEach((s) => assert.ok(track.some((one) => inside(s, one))));

    const end = ring.chain(p, p.rest).units;
    assert.equal(new Set(p.seats.map((s) => p.giver(s.i).i)).size, p.seats.length);
    p.seats.forEach((s) => {
      const friend = p.giver(s.i);
      assert.notEqual(friend.i, s.i, "面前不是自己");
      const one = end.find((unit) => unit.i === friend.i);
      assert.ok(inside(s, ring.spot(p, one.who), 6) && inside(s, ring.spot(p, one.house), 6), "人和楼都站在这块屏里");
      assert.ok(s.homes.length >= 1 && s.homes.every((home) => inside(s, [home.x, home.y])));
      assert.deepEqual(ring.kept(p, s.i), [{ kind: "flag", icon: "hike", tint: friend.tint }]);
    });
  });
}

test("合上的一刻弹一下，之后收住", () => {
  const p = worldOf(LAYS.一排三块);
  const wide = Array.from({ length: 600 }, (_, i) => ring.pose(p, i / 100).wide);
  assert.ok(Math.min(...wide) < 0.93 && Math.max(...wide) > 1.02);
  assert.ok(Math.abs(ring.pose(p, 6).wide - 1) < 0.001);
});
