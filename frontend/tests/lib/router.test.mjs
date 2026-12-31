import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHash as parse, toHash } from "../../src/lib/router.js";

const ROUTES = {
  list: { title: "清单" },
  explore: { title: "探索", param: "explorationId", required: true },
  match: { title: "匹配", param: "explorationId" },
};
const parseHash = (hash) => parse(hash, ROUTES);

test("路由解析出页面和数字参数", () => {
  const { name, title, path, params } = parseHash("#/explore/3");
  assert.deepEqual([name, title, path, params], ["explore", "探索", "/explore/3", { explorationId: 3 }]);
  assert.deepEqual(parseHash("#/match").params, {});
  assert.deepEqual(parseHash("#/match/7").params, { explorationId: 7 });
  assert.deepEqual(parseHash("#/match/1/").params, { explorationId: 1 });
});

test("不认识的地址返回 null", () => {
  for (const hash of ["", "#", "#/", "#/nope", "#/explore", "#/explore/abc", "#/match/0", "#/match/-1",
    "#/list/3", "#/match/1/x", "#/constructor", "#/__proto__"]) {
    assert.equal(parseHash(hash), null, hash);
  }
});

test("navigate 接受带或不带 # 的路径", () => {
  assert.equal(toHash("/match/3"), "#/match/3");
  assert.equal(toHash("#/list"), "#/list");
  assert.equal(toHash("about"), "#/about");
});

test("写了 words 的地址只认那几个词", () => {
  const routes = { show: { param: "demo", required: true, words: ["couple", "family"] } };
  assert.deepEqual(parse("#/show/couple", routes).params, { demo: "couple" });
  for (const hash of ["#/show", "#/show/7", "#/show/boss"]) assert.equal(parse(hash, routes), null, hash);
});
