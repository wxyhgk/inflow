import assert from "node:assert/strict";
import { test } from "node:test";
import { forms, themes } from "../registry.mjs";
import { item, lengthOf, setup } from "./canvas.mjs";

const look = themes.find((theme) => theme.id === "dusk").tree;
const form = forms.find((f) => f.id === "tree");
const ids = (stage) => stage.items.map((i) => i.id);

test("演到一半再次按下，直接收尾，不会再结束第二次", async () => {
  const { stage, done, run, say } = await setup({ look, form });
  stage.setItems([]);
  await say(1);
  run(2);
  stage.hold(5);
  assert.deepEqual(done, [1]);
  assert.deepEqual(ids(stage), [1]);
  stage.cancel();
  run(lengthOf(stage) + 1);
  assert.deepEqual(done, [1]);
});

test("没存成的那件不会留在画面上", async () => {
  const { stage, done, run, say } = await setup({ look, form });
  stage.setItems([item(1)]);
  await say("new-1");
  run(1);
  stage.fail();
  assert.deepEqual(ids(stage), [1]);
  assert.equal(done.length, 1);
});

test("减少动态效果时直接停在结果上", async () => {
  const { stage, done, say } = await setup({ look, form, still: true });
  stage.setItems([]);
  await say(1);
  assert.deepEqual([done, ids(stage)], [[1], [1]]);
});

test("第一次读到清单不演；之后别处来的新事从种子落下开始演，多件只演最后一件", async () => {
  const { stage, done, run } = await setup({ look, form });
  assert.equal(stage.setItems([item(1), item(2)]), null);
  assert.equal(stage.show, null);
  const grown = stage.setItems([item(1), item(4), item(3), item(2)]);
  assert.equal(grown.id, 4);
  assert.deepEqual(ids(stage), [1, 2, 3]);
  run(0.1);
  assert.deepEqual(stage.show.playing.map((cue) => cue.act.id), ["seed"]);
  run(lengthOf(stage));
  assert.deepEqual([done, ids(stage)], [[4], [1, 2, 3, 4]]);
});

test("自己说的那件不会被当成别处来的，存好后用清单里的版本", async () => {
  const { stage, done, run, say } = await setup({ look, form });
  stage.setItems([item(1)]);
  await say("new-1");
  stage.saved(stage.show.item, 2);
  const stored = { ...item(2), key: "sea" };
  assert.equal(stage.setItems([item(1), stored]), null);
  run(1);
  stage.finish();
  assert.equal(stage.items.at(-1), stored);
  assert.equal(stage.setItems([item(1)]), null); // 较早发出的读取晚回来
  assert.equal(stage.setItems([item(1), stored]), null);
  assert.deepEqual([done, stage.show], [[2], null]);
});

test("正在说话时来了新事，不打断", async () => {
  const { stage } = await setup({ look, form });
  stage.setItems([item(1)]);
  stage.hold(5);
  assert.equal(stage.setItems([item(1), item(2)]), null);
  assert.deepEqual([stage.show, ids(stage)], [null, [1, 2]]);
});

test("已经在画面上的保持原位，指到哪盏就是哪盏", async () => {
  const { stage, run } = await setup({ look, form });
  stage.setItems([item(5), item(6)]);
  run(0.2);
  stage.setItems([item(6), item(5)]);
  assert.deepEqual(ids(stage), [5, 6]);
  const lamp = stage.find(6);
  assert.equal(stage.point(lamp.x, lamp.y).item.id, 6);
  assert.equal(stage.point(1, 1), null);
  assert.equal(stage.find(99), null);
});

test("图标改了只换灯里的画：旧的留着、新的淡入，不重演，也不算新事", async () => {
  const { stage, done, run, drawn } = await setup({ look, form });
  stage.setItems([item(1)]);
  await null;
  assert.deepEqual(drawn(), ["hike"]);
  assert.equal(stage.setItems([{ ...item(1), key: "sea" }]), null);
  assert.equal(stage.show, null);
  assert.deepEqual(drawn(), ["hike"]); // 新画还没准备好
  await null;
  assert.deepEqual(drawn(), ["hike", "sea"]);
  run(1);
  assert.deepEqual(drawn(), ["sea"]);
  assert.deepEqual([done, stage.fading.size], [[], 0]);
});

test("动画没播完时图标改了，用原来的播完，灯亮之后再换", async () => {
  const { stage, done, run, say, drawn } = await setup({ look, form });
  stage.setItems([]);
  await say("new-1");
  stage.saved(stage.show.item, 1);
  assert.equal(stage.setItems([{ ...item(1), key: "sea" }]), null);
  await null;
  const seen = new Set();
  while (stage.show) drawn().forEach((key) => stage.show && seen.add(key));
  assert.deepEqual([[...seen], done], [["hike"], [1]]);
  assert.deepEqual(drawn(), ["hike", "sea"]);
  run(1);
  assert.deepEqual(drawn(), ["sea"]);
});

test("减少动态效果时图标直接换", async () => {
  const { stage, drawn } = await setup({ look, form, still: true });
  stage.setItems([item(1)]);
  await null;
  stage.setItems([{ ...item(1), key: "sea" }]);
  await null;
  assert.deepEqual(drawn(), ["sea"]);
});

test("记完以后说话的那团光退下，再回来时重新出现", async () => {
  const { stage, run } = await setup({ look, form });
  stage.resting = true;
  run(2);
  assert.ok(stage.away > 0.99);
  stage.resting = false;
  run(2);
  assert.ok(stage.away < 0.01);
});
