import assert from "node:assert/strict";
import test from "node:test";
import { wishOf } from "../../src/lib/wish.js";

test("想做的事和做成的事分得开", () => {
  assert.equal(wishOf("想去看一次极光"), "去看一次极光");
  assert.equal(wishOf(" 我一直想学游泳"), "学游泳");
  for (const said of ["跑完了十公里", "想起外婆了", "我想想", "想他了", "把想法写下来了", "想"]) assert.equal(wishOf(said), null, said);
});
