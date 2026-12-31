import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import catalog from "../../../shared/scenes.json" with { type: "json" };
import { KIND, kindOf } from "../../src/explore/kind.js";

test("从标题先替人选好一类；认不出就空着", () => {
  assert.equal(kindOf("学会游泳"), "learn_swim");
  assert.equal(kindOf("去跳伞"), "first_skydive");
  assert.equal(kindOf("想明白一件事"), "");
});

test("图标和类别都真的有", () => {
  const known = readFileSync(new URL("../../../backend/app/catalog.py", import.meta.url), "utf8");
  for (const [icon, kind] of Object.entries(KIND)) {
    assert.ok(catalog.some((one) => one.key === icon), icon);
    assert.ok(known.includes(`"${kind}":`), kind);
  }
});
