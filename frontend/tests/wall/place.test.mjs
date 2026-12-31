import assert from "node:assert/strict";
import { test } from "node:test";
import { landing, picture, shift } from "../../src/wall/place.js";

const PHONE = { width: 390, height: 844, mm: 0.16, lift: 0 };
const MAC = { width: 1440, height: 900, mm: 0.2, lift: 0 };
const box = { w: 340, h: 220 };
const put = (id, screen, col, row) => ({ ...screen, id, col, row });
const middle = (s) => ({ x: s.x + s.w / 2, y: s.y + s.h / 2 });

test("两块屏：左右上下四个地方，自己现在的位置不算", () => {
  const { blocks, spots } = picture([put("a", MAC, 0, 0), put("b", PHONE, 1, 0)], box, "b");
  assert.deepEqual(spots.map((s) => s.side).sort(), ["down", "left", "up"]);
  for (const r of [...blocks, ...spots]) assert.ok(r.x >= -1e-6 && r.y >= -1e-6 && r.x + r.w <= box.w + 1e-6 && r.y + r.h <= box.h + 1e-6, "都在图里");
  for (const s of spots) assert.equal(landing(spots, middle(s)), s, "拖到哪儿就是哪儿");
});

test("三块屏：能插到两块中间，也能放到任一块旁边", () => {
  const row = [put("a", MAC, 0, 0), put("b", PHONE, 1, 0), put("c", PHONE, 2, 0)];
  const { blocks, spots } = picture(row, box, "c");
  const [a, b] = blocks;
  const between = landing(spots, { x: (a.x + a.w + b.x) / 2, y: a.y + a.h * 0.7 });
  assert.equal(between.taken, true);
  assert.deepEqual([between.to, between.side], ["a", "right"]);
  assert.equal(landing(spots, { x: b.x + b.w / 2, y: b.y - 30 }).side, "up");
  assert.ok(spots.every((s) => s.to !== "c"));
});

test("只有一块屏就没有别的地方可去", () => {
  const { blocks, spots } = picture([put("a", MAC, 0, 0)], box, "a");
  assert.equal(blocks.length, 1);
  assert.equal(landing(spots, { x: 1, y: 1 }), null);
});

test("位置变了，画面从那一边滑进来；没变就不滑", () => {
  const [a, b] = [put("a", PHONE, 0, 0), put("b", PHONE, 1, 0)];
  const up = [{ ...b, col: 0, row: 0 }, { ...a, col: 0, row: 1 }];
  assert.equal(shift([a, b], [a, b], "b"), null);
  assert.equal(shift([a, b], [{ ...a, lift: 4 }, b], "b"), null);
  const [dx, dy] = shift([a, b], up, "b");
  assert.ok(dx < 0 && dy < 0 && Math.hypot(dx, dy) <= 1 + 1e-9, "从右边挪到上面：往左上走");
  assert.ok(shift([a], [a, b], "a")[0] < 0, "右边多了一块，自己就成了左边");
});
