import assert from "node:assert/strict";
import { test } from "node:test";
import { into, next, words } from "../../src/bots/bots.js";

test("每一步都有一句话", () => {
  for (const state of ["none", "loading", "waiting", "scanned", "pin", "done", "expired", "failed"]) assert.ok(words({ state, note: "" }, "微信"), state);
  assert.equal(words({ state: "waiting", note: "" }, "QQ"), "用手机QQ扫一扫");
  assert.equal(words({ state: "failed", note: "看看网络" }, "QQ"), "看看网络");
});

test("过期自己换，接好一个换下一张；没拿到就过一会儿再试", () => {
  const what = (state, guest = true) => next({ state }, guest, true)?.[0] ?? null;
  assert.deepEqual(["none", "expired", "failed", "done"].map((s) => what(s)), ["start", "start", "start", "start"]);
  assert.deepEqual(["loading", "waiting", "scanned", "pin"].map((s) => what(s)), ["look", "look", "look", "look"]);
  assert.equal(what("done", false), null); // 自己只用扫一次
  assert.ok(next({ state: "failed" }, true, true)[1] >= 10000);
});

test("页面不在前台时不换也不问", () => {
  for (const state of ["none", "waiting", "expired", "failed", "done"]) assert.equal(next({ state }, true, false), null);
  assert.equal(next(null, true, true), null);
});

test("扫之前就写明会记到谁那里", () => {
  assert.match(into(false, "小明"), /小明/);
  assert.doesNotMatch(into(true, "林晚"), /林晚/);
});
