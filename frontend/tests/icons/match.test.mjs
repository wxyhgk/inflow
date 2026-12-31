import assert from "node:assert/strict";
import { test } from "node:test";
import { iconFor } from "../../src/icons/match.js";

test("从一句话认出该挂哪盏灯，认不出就是新芽", () => {
  assert.equal(iconFor("第一次一个人爬上了山顶"), "hike");
  assert.equal(iconFor("和老朋友去了一趟泉州"), "city");
  assert.equal(iconFor("学会弹一首完整的吉他曲"), "music");
  assert.equal(iconFor("给外婆做了一顿饭"), "cook");
  assert.equal(iconFor("发了一会儿呆"), "sprout");
});
