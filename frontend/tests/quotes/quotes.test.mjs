import assert from "node:assert/strict";
import { test } from "node:test";
import rows from "../../../shared/quotes.json" with { type: "json" };
import { signed } from "../../src/quotes/quotes.js";
import { files, read } from "../registry.mjs";

test("带作者和出处；查不到出处的写「网传」", () => {
  assert.equal(signed({ author: "王勃", work: "滕王阁序", verified: true }), "王勃《滕王阁序》");
  assert.equal(signed({ author: "《论语》", work: "论语·微子", verified: true }), "《论语》");
  assert.equal(signed({ author: "网传", work: "", verified: false }), "网传");
  assert.equal(signed({ author: "某位名人", work: "", verified: false }), "网传，某位名人");
  for (const row of rows) {
    assert.equal(/网传/.test(signed(row)), !row.verified, row.id);
    assert.doesNotMatch(signed(row), /undefined|null|《《/, row.id);
  }
});

test("句子只从后端来，页面里没有写死的，也没有收藏和分享", () => {
  const code = files("quotes", ".js").concat(files("quotes", ".jsx")).map(read).join("\n");
  assert.doesNotMatch(code, /收藏|分享|每日/);
  for (const { text } of rows) assert.ok(!code.includes(text));
});
