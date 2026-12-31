import assert from "node:assert/strict";
import { test } from "node:test";
import { idIn, without } from "../../src/mylink/mylink.js";

test("认得出地址里的 id，去掉以后要去的地方还在", () => {
  const place = new URL("http://192.168.1.5:8000/?id=%E5%B0%8F%E6%BB%A1-7k3q9f2m#/wall/1234");
  assert.equal(idIn(place), "小满-7k3q9f2m");
  assert.equal(without(place), "/#/wall/1234");
  assert.equal(without(new URL("http://a.test/?x=1&id=b#/tree")), "/?x=1#/tree");
  assert.equal(idIn(new URL("http://a.test/#/wall/1234")), null);
});
