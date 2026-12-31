import assert from "node:assert/strict";
import { test } from "node:test";
import { Edge, step, wayTo } from "../../src/forms/journey.js";

const all = ["island", "city", "planet", "tree", "stars"].map((id) => ({ id }));

test("星图、星球、岛、城市是一条路，画不了的跳过", () => {
  assert.equal(step(all, "stars", "in").id, "planet");
  assert.equal(step(all, "planet", "in").id, "island");
  assert.equal(step(all, "island", "in").id, "city");
  assert.equal(step(all, "city", "in"), undefined);
  assert.equal(step(all, "stars", "out"), undefined);
  assert.equal(step(all, "tree", "in"), undefined, "小树不在路上");
  assert.equal(step(all.filter(({ id }) => id !== "planet"), "stars", "in").id, "island");
  assert.deepEqual([wayTo("stars", "city"), wayTo("city", "island"), wayTo("tree", "city")], ["in", "out", undefined]);
});

test("拉到头还要再拉一段才换；刚换过来的惯性不算", () => {
  const edge = new Edge(0);
  assert.equal(edge.push(2, true, 20), null, "还是上一下的惯性");
  assert.equal(edge.push(2, true, 400), null, "画面还没落稳");
  assert.equal(edge.push(1.1, true, 1000), null, "不够");
  assert.equal(edge.push(1.2, true, 1020), "in");
  assert.equal(edge.push(2, true, 1040), null, "同一下不会连换两次");
  assert.equal(edge.push(0.5, false, 1500), null, "没到头");
  assert.equal(edge.push(0.5, true, 1520), "out");
});
