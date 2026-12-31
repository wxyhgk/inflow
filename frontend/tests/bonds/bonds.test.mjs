import assert from "node:assert/strict";
import { test } from "node:test";
import { badges } from "../../src/bonds/badge.js";
import { bondWith, byPerson, KINDS, recolour, coupleWith, inviter, mark, nameOf, nextInvitation, shown, stateOf } from "../../src/bonds/bonds.js";
import { forms, themes } from "../registry.mjs";
import { setup } from "../stage/canvas.mjs";

const me = { id: 1, display_name: "我自己" };
const lin = { id: 2, display_name: "小林" };
const zhou = { id: 3, display_name: "阿舟" };
const bond = (more) => ({ id: 7, kind: "couple", name: "", state: "together", people: [{ user: lin, state: "together" }], items: [], ...more });
const family = [{ user: lin, state: "together" }, { user: zhou, state: "invited" }];

test("名字和状态说人话", () => {
  assert.equal(nameOf(bond()), "我和 小林");
  assert.equal(nameOf(bond({ people: [] })), "两个人"); // 对方删掉了自己的全部内容
  assert.equal(nameOf(bond({ kind: "family", people: family })), "一家人");
  assert.equal(nameOf(bond({ kind: "family", name: "晚晚家" })), "晚晚家");
  assert.equal(stateOf(bond({ kind: "family", people: family })), "2 个人");
  assert.equal(nameOf(bond({ kind: "friends", people: family })), "我和 小林、阿舟");
  assert.equal(nameOf(bond({ kind: "friends", people: [] })), "朋友");
  assert.equal(stateOf(bond({ kind: "friends", people: family })), "朋友");
  assert.equal(stateOf(bond({ state: "waiting", people: [{ user: zhou, state: "invited" }] })), "等 阿舟 回答");
});

test("每份邀请只提醒一次，正开着的不提醒，每个人各记各的", () => {
  const asks = bond({ state: "invited" });
  assert.equal(inviter(asks), lin);
  assert.equal(nextInvitation([bond(), asks], me, [], "/tree"), asks);
  assert.equal(nextInvitation([asks], me, [], "/bonds/7"), undefined);
  assert.equal(nextInvitation([asks], me, [mark(me, asks)], "/tree"), undefined);
  assert.equal(nextInvitation([asks], zhou, [mark(me, asks)], "/tree"), asks);
});

test("三种关系各有自己的说法；还有的那种不再邀请", () => {
  assert.deepEqual(KINDS.map((k) => k.id), ["couple", "family", "friends"]);
  assert.equal(new Set(KINDS.map((k) => k.asks)).size, 3);
  assert.equal(bondWith([bond(), bond({ id: 8, kind: "friends" })], 2, "friends").id, 8);
  assert.equal(bondWith([bond({ kind: "friends", state: "memory" })], 2, "friends"), undefined);
});

test("成了回忆以后，可以重新在一起", () => {
  assert.equal(coupleWith([bond()], 2).id, 7);
  assert.equal(coupleWith([bond({ state: "memory" }), bond({ kind: "family" })], 2), undefined);
});

const items = [
  { id: 1, title: "看海", status: "done", by: 1, hidden: true, scene: null },
  { id: 2, title: "学游泳", status: "open", by: 2, hidden: false, scene: { icon: "swim" } },
  { id: 3, title: "爬山", status: "done", by: 1, hidden: false, scene: null },
];

test("藏起来的不进共同的画面，但自己的列表里还在", () => {
  const all = bond({ items });
  assert.deepEqual(shown(all).map((i) => [i.id, i.done]), [[2, false], [3, true]]);
  assert.equal(shown(all)[0].key, "swim");
  assert.deepEqual(byPerson(all, me).map((g) => [g.user.id, g.mine, g.items.length]), [[1, true, 2], [2, false, 1]]);
});

test("放在一起的人颜色分得开", () => {
  const hues = (list) => recolour(list.map((avatar_hue, id) => ({ id, avatar_hue }))).map((u) => u.avatar_hue);
  assert.deepEqual(hues([10, 200]), [10, 200], "本来就分得开的不动");
  const four = hues([330, 330, 332, 328]);
  assert.equal(four[0], 330);
  for (const [i, a] of four.entries()) for (const b of four.slice(i + 1)) assert.ok(Math.min(Math.abs(a - b), 360 - Math.abs(a - b)) >= 45, `${four}`);
  assert.equal(new Set(hues(Array(12).fill(100))).size, 12);
});

test("每种形式都能标出是谁的", async () => {
  for (const form of forms) {
    const letters = [];
    const look = { ...themes[0].tree };
    look.layers = [...look.layers, badges(new Map([[1, { fill: "a", ink: "b", letter: "我" }], [2, { fill: "c", ink: "d", letter: "小" }]]))];
    const { stage, run } = await setup({ look, form, still: true, size: [1200, 800] });
    const pen = stage.g;
    stage.g = new Proxy(pen, { get: (own, key) => (key === "fillText" ? (text) => letters.push(text) : own[key]) });
    stage.setItems([{ id: 1, title: "看海", key: "sea", done: true, by: 1 }, { id: 2, title: "爬山", key: "hike", done: true, by: 2 }]);
    await new Promise(setImmediate);
    letters.length = 0;
    run(0.1);
    assert.ok(letters.includes("我") && letters.includes("小"), form.id);
  }
});
