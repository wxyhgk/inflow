import assert from "node:assert/strict";
import { test } from "node:test";
import { offsetFrom } from "../../src/wall/clock.js";
import { bounce, GAP, glow, ground, lampsIn, layout, SPEED, walker } from "../../src/wall/world.js";

const phone = { id: "a", width: 390, height: 844, mm: 0.16, lift: 0 };
const mac = { id: "b", width: 1440, height: 900, mm: 0.2, lift: 15 };

test("屏幕按顺序首尾相接，中间留出边框", () => {
  const { slots, width } = layout([phone, mac]);
  assert.equal(slots[1].x, 390 * 0.16 + GAP);
  assert.equal(width, 390 * 0.16 + GAP + 1440 * 0.2);
  assert.equal(layout([mac, phone]).slots[0].id, "b");
});

test("同一时刻每块屏算出同一个位置，走完一圈再从左边进来", () => {
  const width = 400;
  assert.equal(walker(0, 1000, width).x, -30);
  assert.ok(walker(5000, 0, width).x < walker(6000, 0, width).x);
  const lap = (width + 60) / SPEED;
  assert.ok(Math.abs(walker(lap + 500, 0, width).x - walker(500, 0, width).x) < 1e-6);
});

test("走到才亮，亮过就不再全暗", () => {
  const width = 400;
  const reach = (30 + 200) / SPEED;
  assert.equal(glow(reach - 50, 0, width, 200), 0);
  assert.ok(glow(reach + 300, 0, width, 200) > 0.9);
  assert.ok(glow(reach + 1e6, 0, width, 200) >= 0.4);
});

test("涟漪先到近处再到远处，最后停下", () => {
  const ripple = { x: 100, at: 0 };
  assert.notEqual(bounce(100, ripple, 100), 0);
  assert.equal(bounce(100, ripple, 400), 0);
  assert.notEqual(bounce(1100, ripple, 400), 0);
  assert.equal(bounce(9000, ripple, 400), 0);
  assert.equal(bounce(100, null, 100), 0);
});

test("灯都挂在地面以上、世界以内，窄屏只留最近的几盏", () => {
  const keys = Array.from({ length: 36 }, (_, i) => `k${i}`);
  const few = lampsIn(keys, 62, 5);
  assert.equal(few.length, 4);
  assert.equal(few.at(-1).key, "k35");
  for (const { x, y } of lampsIn(keys, 420, 5)) assert.ok(x > 0 && x < 420 && y > ground(x, 420, 5) + 20);
  assert.deepEqual(lampsIn([], 420, 5), []);
});

test("对表时用来回最快的那次", () => {
  const samples = [{ sent: 0, back: 400, now: 9000 }, { sent: 500, back: 510, now: 5505 }];
  assert.equal(offsetFrom(samples), 5000);
});
