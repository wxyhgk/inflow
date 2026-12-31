import assert from "node:assert/strict";
import { test } from "node:test";
import { byName, mark, newsOf, nextNews } from "../../src/people/people.js";

const hello = (id, more) => ({ id, incoming: true, status: "pending", ...more });

test("每个招呼只提醒一次：跳过回应过的、提醒过的和正开着的", () => {
  const all = [hello(5, { incoming: false }), hello(4, { status: "accepted" }), hello(3), hello(2)];
  assert.equal(nextNews(all, [], "/tree").id, 3);
  assert.equal(nextNews(all, [mark(hello(3))], "/tree").id, 2);
  assert.equal(nextNews(all, [], "/connections/3").id, 2);
  assert.equal(nextNews(all, [2, 3].map((id) => mark(hello(id))), "/tree"), undefined);
  // 演示重置后 id 会重来，那是另一个招呼
  assert.equal(nextNews([hello(3, { created_at: "later" })], [mark(hello(3))], "/tree").id, 3);
});

test("对方答应、来信也提醒，每封一次；虚构的人和自己答应的不提醒", () => {
  const yes = { id: 7, incoming: false, status: "accepted", real: true, created_at: "a", letter: null };
  const kinds = (c, path = "/tree") => newsOf(c, path)?.kind;
  assert.equal(kinds(yes), "yes");
  assert.equal(kinds({ ...yes, incoming: true }), undefined);
  assert.equal(kinds({ ...yes, letter: 3 }), "letter");
  assert.equal(kinds({ ...yes, real: false, letter: 3 }), undefined);
  assert.equal(kinds(yes, "/connections/7"), undefined);
  const first = nextNews([{ ...yes, letter: 3 }], [], "/tree");
  assert.equal(nextNews([{ ...yes, letter: 3 }], [first.mark], "/tree"), undefined);
  assert.equal(nextNews([{ ...yes, letter: 4 }], [first.mark], "/tree").kind, "letter");
});

test("身边的人按名字排，不按灯数排", () => {
  const person = (id, display_name, lamps) => ({ user: { id, display_name }, lamps });
  const sorted = byName([person(1, "周", 9), person(2, "阿舟", 0), person(3, "林", 5)]);
  assert.deepEqual(sorted.map((p) => p.user.display_name), ["阿舟", "林", "周"]);
});
