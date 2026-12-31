import assert from "node:assert/strict";
import { test } from "node:test";
import { growTree } from "../../src/forms/tree/growth.js";

test("枝越多，树干越粗", () => {
  assert.ok(growTree(13).nodes[0].r > growTree(12).nodes[0].r);
});
