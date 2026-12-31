import assert from "node:assert/strict";
import { test } from "node:test";
import { FORMS } from "../../src/forms/index.js";
import { forms } from "../registry.mjs";

const thing = (id, more) => ({ id, status: "done", completed_on: "2026-05-01", ...more });

test("放进画面的事：平面的形式只放今年做到的，地图放全部，按记下的先后排", () => {
  const items = [thing(4, { completed_on: "2026-01-02" }), thing(3, { status: "open", completed_on: null }), thing(2), thing(1, { completed_on: "2024-01-01" })];
  for (const form of forms) assert.deepEqual(form.pick(items, 2026).map((i) => i.id), form.Stage ? [1, 2, 3, 4] : [4, 2], form.id);
});

test("默认是我的世界；画不了 3D 的机器上只剩平面的形式", async () => {
  assert.equal(FORMS[0].id, "world");
  globalThis.document = { createElement: () => ({ getContext: () => null }) };
  try {
    const { FORMS: left } = await import("../../src/forms/index.js?plain");
    assert.deepEqual(left.map((f) => f.id), ["tree", "stars"]);
  } finally {
    delete globalThis.document;
  }
});

test("每个形式都登记了，id 不重复", () => {
  assert.deepEqual(new Set(FORMS), new Set(forms));
  assert.equal(new Set(FORMS.map((f) => f.id)).size, FORMS.length);
});

for (const form of forms) {
  test(`${form.id}：接口齐全`, () => {
    for (const key of ["id", "name", "done", "grow", "place"]) assert.equal(typeof form[key], "string", key);
    for (const counts of [[0, 0], [3, 0], [3, 2], [0, 2]]) assert.match(form.tally(2026, ...counts), /^[^{}。，]+$/);
    form.layers.forEach((layer) => assert.equal(typeof layer.draw, "function"));
  });

  test(`${form.id}：多一件事只在后面接着长，原来的都不动`, () => {
    for (const count of [0, 1, 5, 12, 40]) {
      const [small, big] = [form.layout(count), form.layout(count + 1)];
      assert.equal(small.spots.length, count);
      assert.equal(big.spots.length, count + 1);
      const place = ({ x, y, z, parent }) => [x, y, z, parent];
      assert.deepEqual(small.nodes.map(place), big.nodes.slice(0, small.nodes.length).map(place));
      assert.deepEqual(small.spots.map(place), big.spots.slice(0, count).map(place));
      assert.deepEqual(small.branches, big.branches.slice(0, count));
    }
  });

  test(`${form.id}：光从起点走到新的位置`, () => {
    const layout = form.layout(30);
    layout.spots.forEach((spot, index) => {
      const path = form.route(layout, index);
      assert.ok(path.length > 1);
      if (!form.Stage) assert.deepEqual([path[0].x, path[0].y], [0, 0]);
      assert.ok(Math.hypot(path.at(-1).x - spot.x, path.at(-1).y - spot.y) < 1e-9);
    });
  });

  if (!form.Stage) test(`${form.id}：事情很多时位置也不重叠，都在画面里`, () => {
    const { spots } = form.layout(120);
    spots.forEach((a, i) => {
      assert.ok(Math.abs(a.x) < 0.55 && a.y > 0.15 && a.y < 1.05, `第 ${i} 件在画面外`);
      spots.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 0.02));
    });
  });
}
