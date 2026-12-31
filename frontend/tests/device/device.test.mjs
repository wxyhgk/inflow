import assert from "node:assert/strict";
import { test } from "node:test";
import { createGestures, keyToAction } from "../../src/device/gestures.js";
import { presetsFor } from "../../src/device/presets.js";
import { createEventQueue } from "../../src/device/queue.js";

// 手动推进的时钟，测试不用真的等待。
function setup() {
  const seen = [];
  const timers = new Map();
  let now = 0;
  let nextId = 1;
  const gestures = createGestures({
    onGesture: (kind) => seen.push(kind),
    setTimer: (fn, ms) => (timers.set(nextId, { fn, at: now + ms }), nextId++),
    clearTimer: (id) => timers.delete(id),
  });
  const wait = (ms) => {
    now += ms;
    for (const [id, timer] of [...timers].sort((a, b) => a[1].at - b[1].at)) {
      if (timer.at <= now && timers.delete(id)) timer.fn();
    }
  };
  const click = () => (gestures.down(100, 100), gestures.up(102, 101));
  const drag = (dx, dy = 0) => (gestures.down(100, 100), gestures.move(100 + dx, 100 + dy), gestures.up(100 + dx, 100 + dy));
  return { seen, gestures, wait, click, drag };
}

test("单击等到确认没有第二下才触发一次", () => {
  const { seen, wait, click } = setup();
  click();
  wait(200);
  assert.deepEqual(seen, []);
  wait(100);
  assert.deepEqual(seen, ["tap"]);
});

test("双击不会同时触发单击", () => {
  const { seen, wait, click } = setup();
  click();
  wait(150);
  click();
  wait(1000);
  assert.deepEqual(seen, ["double_tap"]);
});

test("间隔较久的两下是两次单击", () => {
  const { seen, wait, click } = setup();
  click();
  wait(400);
  click();
  wait(400);
  assert.deepEqual(seen, ["tap", "tap"]);
});

test("左右滑翻页；竖着划、划得太短都不算", () => {
  const { seen, wait, drag } = setup();
  drag(-60, 8);
  drag(60, -8);
  drag(20);
  drag(40, 60);
  wait(1000);
  assert.deepEqual(seen, ["swipe_left", "swipe_right"]);
});

test("长按触发一次，松手后不再算单击；拖动中不算长按", () => {
  const { seen, gestures, wait } = setup();
  gestures.down(100, 100);
  wait(600);
  gestures.up(100, 100);
  wait(1000);
  assert.deepEqual(seen, ["long_press"]);

  gestures.down(100, 100);
  gestures.move(130, 100);
  wait(600);
  gestures.up(100, 100);
  wait(1000);
  assert.deepEqual(seen, ["long_press"]);
});

test("单击后立刻滑动，两个动作都保留且顺序不变", () => {
  const { seen, wait, click, drag } = setup();
  click();
  wait(100);
  drag(-60);
  wait(1000);
  assert.deepEqual(seen, ["tap", "swipe_left"]);
});

test("系统打断（如页面滚动）时不触发手势", () => {
  const { seen, gestures, wait } = setup();
  gestures.down(100, 100);
  gestures.cancel();
  wait(1000);
  assert.deepEqual(seen, []);
});

test("键盘与手势等价，带修饰键或按住不放时不响应", () => {
  assert.equal(keyToAction({ key: "ArrowRight" }), "swipe_left");
  assert.equal(keyToAction({ key: "ArrowLeft" }), "swipe_right");
  assert.equal(keyToAction({ key: "ArrowUp" }), "raise");
  assert.equal(keyToAction({ key: "ArrowDown" }), "lower");
  assert.equal(keyToAction({ key: "Enter" }), "tap");
  assert.equal(keyToAction({ key: "Enter", shiftKey: true }), "double_tap");
  assert.equal(keyToAction({ key: " " }), "talk");
  assert.equal(keyToAction({ key: "Tab" }), null);
  assert.equal(keyToAction({ key: "ArrowLeft", altKey: true }), null);
  assert.equal(keyToAction({ key: "Enter", repeat: true }), null);
});

// 每次 send 都挂起，由测试决定何时成功或失败。
function queueSetup() {
  const calls = [];
  const results = [];
  const errors = [];
  const queue = createEventQueue({
    send: (event) => new Promise((resolve, reject) => calls.push({ event, resolve, reject })),
    onResult: (result) => results.push(result),
    onError: (error, event) => errors.push([error.message, event.kind]),
  });
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  return { queue, calls, results, errors, settle, kinds: () => calls.map((c) => c.event.kind) };
}

test("快速点击逐个发送，前一个有结果才发下一个", async () => {
  const { queue, calls, results, settle, kinds } = queueSetup();
  queue.push({ kind: "swipe_left" });
  queue.push({ kind: "tap" });
  assert.deepEqual(kinds(), ["swipe_left"]);
  calls[0].resolve("a");
  await settle();
  assert.deepEqual(kinds(), ["swipe_left", "tap"]);
  calls[1].resolve("b");
  await settle();
  assert.deepEqual(results, ["a", "b"]);
});

test("失败时丢弃后面排队的操作，重试只重发失败的那个", async () => {
  const { queue, calls, results, errors, settle, kinds } = queueSetup();
  queue.push({ kind: "voice", text: "记下：去看海" });
  queue.push({ kind: "double_tap" });
  calls[0].reject(new Error("连不上"));
  await settle();
  assert.deepEqual(errors, [["连不上", "voice"]]);
  assert.deepEqual(kinds(), ["voice"]);

  queue.retry();
  queue.retry();
  assert.deepEqual(calls[1].event, { kind: "voice", text: "记下：去看海" });
  calls[1].resolve("ok");
  await settle();
  assert.deepEqual(results, ["ok"]);
  assert.equal(calls.length, 2);
});

test("前面的操作失败时，遮住屏幕仍会送到，失败的操作仍可重试", async () => {
  const { queue, calls, errors, settle, kinds } = queueSetup();
  queue.push({ kind: "tap" });
  queue.push({ kind: "swipe_left" });
  queue.push({ kind: "lower" });
  calls[0].reject(new Error("连不上"));
  await settle();
  assert.deepEqual(kinds(), ["tap", "lower"]);
  calls[1].resolve();
  await settle();
  queue.retry();
  assert.deepEqual(kinds(), ["tap", "lower", "tap"]);
  assert.equal(errors.length, 1);
});

test("失败后重新读取状态，不影响重试；连续的读取合并为一次", async () => {
  const { queue, calls, settle, kinds } = queueSetup();
  queue.push({ kind: "tap" });
  queue.push({ kind: "sync" });
  queue.push({ kind: "sync" });
  calls[0].resolve();
  await settle();
  calls[1].resolve();
  await settle();
  assert.deepEqual(kinds(), ["tap", "sync"]);

  queue.push({ kind: "mute" });
  calls[2].reject(new Error("x"));
  await settle();
  queue.push({ kind: "sync" });
  calls[3].resolve();
  await settle();
  queue.retry();
  assert.equal(calls[4].event.kind, "mute");
});

test("预设短句随页面变化，探索时对应当前这一问", () => {
  const at = (page, index = 0, count = 0) => presetsFor({ page, screen: { index, count } });
  assert.match(at("explore", 0, 3).phrases[0], /爸爸在旁边/);
  assert.notDeepEqual(at("explore", 0, 3).phrases, at("explore", 1, 3).phrases);
  assert.match(at("explore", 2, 3).label, /虚构/);
  assert.ok(at("explore").phrases.includes("开始探索"));
  for (const page of ["clock", "items", "match", "twin"]) assert.ok(at(page).phrases.length >= 2);
});
