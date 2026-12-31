import assert from "node:assert/strict";
import test from "node:test";
import { fits, search } from "../../src/ties/ties.js";

const people = ["小满", "Ann Lee", "阿川"].map((display_name, i) => ({ id: i + 1, display_name }));
const ids = (...args) => search(people, ...args).map((one) => one.id);

test("搜名字不分大小写和空格，选中的人一直留着", () => {
  assert.deepEqual(ids(""), [1, 2, 3]);
  assert.deepEqual(ids("annl"), [2]);
  assert.deepEqual(ids("川", [1]), [1, 3]);
  assert.deepEqual(ids("没有"), []);
});

test("情侣只能两个人，家人和朋友两个以上", () => {
  assert.deepEqual([1, 2, 3].map((n) => fits("couple", n)), [false, true, false]);
  assert.deepEqual([1, 2, 12, 13].map((n) => fits("friends", n)), [false, true, true, false]);
});
