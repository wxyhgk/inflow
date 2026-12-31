import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { api, ApiError, whenStranger } from "../../src/lib/api.js";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function respond(status, body) {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, ...options });
    const text = body === undefined || typeof body === "string" ? body : JSON.stringify(body);
    return new Response(text ?? null, { status });
  };
  return calls;
}

async function failure(promise) {
  const error = await promise.then(
    () => assert.fail("应当抛出 ApiError"),
    (e) => e,
  );
  assert.ok(error instanceof ApiError);
  return error;
}

test("成功时返回 JSON 原样，204 返回 null", async () => {
  respond(200, { connections: [] });
  assert.deepEqual(await api.connections(), { connections: [] });
  const calls = respond(204);
  assert.equal(await api.deleteItem(3), null);
  assert.equal(calls[0].method, "DELETE");
  assert.equal(calls[0].url, "/api/items/3");
});

test("业务错误保留后端的 status、code 和文案", async () => {
  respond(409, { detail: { code: "item_done", message: "这件事已经完成了。" } });
  const error = await failure(api.startExploration(1));
  assert.deepEqual([error.status, error.code, error.message], [409, "item_done", "这件事已经完成了。"]);
});

test("422 数组变成可读中文，不带英文原文", async () => {
  respond(422, {
    detail: [
      { type: "string_too_long", loc: ["body", "title"], msg: "String should have at most 80 characters", ctx: { max_length: 80 } },
      { type: "too_short", loc: ["body", "samples"], msg: "List should have at least 1 item", ctx: { min_length: 1 } },
      { type: "value_error", loc: ["body", "answer"], msg: "Value error, 回答不能只有空格。", ctx: {} },
      { type: "missing", loc: ["body", "body"], msg: "Field required" },
      { type: "literal_error", loc: ["body", "status"], msg: "Input should be 'open' or 'done'" },
    ],
  });
  const error = await failure(api.createItem({}));
  assert.equal(error.code, "invalid");
  assert.match(error.message, /标题最多 80 个字/);
  assert.match(error.message, /语气样例至少要 1 条/);
  assert.match(error.message, /回答不能只有空格/);
  assert.match(error.message, /不能为空/);
  assert.doesNotMatch(error.message, /[a-z]{3,}/i);
});

test("非 JSON 的错误页和成功页都给出中文说明", async () => {
  respond(500, "Internal Server Error");
  const broken = await failure(api.me());
  assert.deepEqual([broken.status, broken.code], [500, "server_error"]);
  assert.doesNotMatch(broken.message, /Internal/);
  respond(200, "<p>hi</p>");
  assert.equal((await failure(api.me())).code, "bad_response");
});

test("连不上时说一句能照做的话", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };
  const error = await failure(api.meta());
  assert.deepEqual([error.status, error.code], [0, "offline"]);
  assert.match(error.message, /Wi-Fi/);
});

test("查询参数省略空值，请求体只含给定字段", async () => {
  const calls = respond(200, {});
  await api.listItems();
  await api.listItems({ status: "open", year: 2026 });
  await api.startExploration(3);
  assert.equal(calls[0].url, "/api/items");
  assert.equal(calls[1].url, "/api/items?status=open&year=2026");
  assert.equal(calls[2].body, '{"item_id":3}');
});

test("不管哪个请求碰到 join_first 都会通知一次，别的错误不会", async () => {
  const heard = [];
  whenStranger((error) => heard.push(error.code));
  respond(401, { detail: { code: "join_first", message: "先告诉大家怎么称呼你。" } });
  await failure(api.listItems());
  respond(403, { detail: { code: "owner_only", message: "不行。" } });
  await failure(api.meta());
  whenStranger(() => {});
  assert.deepEqual(heard, ["join_first"]);
});
