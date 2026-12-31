import assert from "node:assert/strict";
import { test } from "node:test";
import { day, isWeb } from "../../src/memory/media.js";
import { api } from "../../src/memory/api.js";

test("来源链接只认网页地址", () => {
  assert.ok(isWeb("https://example.com/a"));
  for (const url of ["javascript:alert(1)", "data:text/html,x", "//example.com", "", null]) assert.ok(!isWeb(url), url);
});

test("日期写成中文，没有日期时不显示", () => {
  assert.equal(day("2026-03-09"), "2026 年 3 月 9 日");
  assert.equal(day(null), undefined);
});

test("上传素材时，请求体就是文件本身，类型用文件自己的", async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    calls.push({ url, ...options });
    return new Response("{}", { status: 201 });
  };
  const file = new Blob(["x"], { type: "image/png" });
  await api.addMedia(7, file, "山顶");
  globalThis.fetch = realFetch;
  assert.equal(calls[0].url, `/api/items/7/media?caption=${encodeURIComponent("山顶")}`);
  assert.equal(calls[0].body, file);
  assert.equal(calls[0].headers["Content-Type"], "image/png");
});
