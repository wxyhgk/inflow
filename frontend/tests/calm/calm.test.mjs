import assert from "node:assert/strict";
import { test } from "node:test";
import { dayOf, toAsk } from "../../src/calm/calm.js";
import { PROMISE } from "../../src/calm/promise.js";
import { files, read } from "../registry.mjs";

// 不挽留：这些规矩写在说明页上，所以要一直是真的。
const sources = [...files(".", ".js"), ...files(".", ".jsx")];
const code = (path) => read(path).replace(/\/\*.*?\*\//gs, "").replace(/^\s*\/\/.*$|\s\/\/ .*$/gm, "");
// 说明页要用这些词讲「我们不做什么」
const spoken = sources.filter((path) => path !== "calm/promise.js");

const HOLDING = /再记一(条|件|次)|再来一(条|次|局)|继续(探索|聊|记录)|再聊|别走|先别|多待|还差/;
const PUSHING = /连续\s*(\d+|[一二三四五六七八九十]+|\$\{[^}]*\})?\s*天|打卡|坚持|排行|排名|榜|未读|好久没|好久不见|别忘了|快来|赶紧|抓紧|错过|等你(回来|回应|很久)|还没做(成|到)|该去/;

test("文案里没有挽留，也没有催促和攀比", () => {
  for (const path of spoken) {
    for (const rule of [HOLDING, PUSHING]) assert.equal(code(path).match(rule)?.[0], undefined, path);
  }
  assert.match(read("calm/index.js"), /promise: PROMISE/);
  assert.ok(PROMISE.length <= 3);
});

test("不发通知，不响，不震，不在标签页上挂数字", () => {
  for (const path of spoken) {
    assert.doesNotMatch(code(path), /\bNotification\b|PushManager|serviceWorker|\.vibrate\(|setAppBadge|new Audio\(/, path);
    assert.doesNotMatch(code(path), /onbeforeunload|"beforeunload"/, path);
  }
});

test("列表都有尽头：滚到底不会自己长，视频不会一直循环", () => {
  for (const path of spoken) {
    assert.doesNotMatch(code(path), /IntersectionObserver|loadMore|加载更多/, path);
    assert.doesNotMatch(code(path), /^\s*loop(=|\s*$)/m, path);
  }
});

test("只有「正在读取」和「正在听」会一直动，提示不闪", () => {
  const moving = files(".", ".css").flatMap((path) => [...read(path).matchAll(/animation:\s*([\w-]+)[^;]*infinite/g)].map((m) => m[1]));
  assert.deepEqual(moving.filter((name) => !["sw-listen", "ui-turn"].includes(name)), []);
});

const NOW = new Date(2026, 11, 31, 9).getTime();
const item = (id, more) => ({ id, status: "open", target_year: 2026, created_at: "2026-03-01T12:00:00Z", ...more });
const ask = (items, more) => toAsk({ items, year: 2026, who: 1, asked: null, now: NOW, ...more });

test("回来时最多问一件，一天只问一次", () => {
  const items = [item(1), item(2), item(3)];
  const first = ask(items);
  assert.ok(items.includes(first));
  assert.equal(ask(items, { asked: { who: 1, day: dayOf(NOW) } }), null);
  assert.ok(ask(items, { asked: { who: 1, day: "2026-12-30" } }));
  assert.ok(ask(items, { asked: { who: 2, day: dayOf(NOW) } }), "换了一个人");
  assert.notEqual(ask(items, { now: NOW + 86_400_000 }).id, first.id, "每天轮着问");
});

test("做完的、今天刚记下的、以后才想做的，都不问", () => {
  assert.equal(ask([]), null);
  assert.equal(ask([item(1, { status: "done" })]), null);
  assert.equal(ask([item(1, { created_at: new Date(NOW - 3_600_000).toISOString() })]), null);
  assert.equal(ask([item(1, { target_year: 2027 })]), null);
});
