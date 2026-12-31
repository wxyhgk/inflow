import assert from "node:assert/strict";
import { test } from "node:test";
import { about, isGuest, isLive } from "../../src/lib/person.js";

test("真人，或主动找来的人，都不当成虚构人物", () => {
  assert.equal(isLive({ real: true, incoming: false }), true);
  assert.equal(isLive({ real: false, incoming: true }), true);
  assert.equal(isLive({ real: false, incoming: false }), false);
  assert.equal(isLive({}), false);
});

test("是不是这台电脑的主人由后端说了算", () => {
  assert.equal(isGuest({ owner: false }), true);
  assert.equal(isGuest({ owner: true }), false);
  assert.equal(about({ city: "杭州", bio: "图书编辑。" }), "杭州。图书编辑。");
  assert.equal(about({ city: "", bio: "" }), "");
});
