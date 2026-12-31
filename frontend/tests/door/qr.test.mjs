import assert from "node:assert/strict";
import test from "node:test";
import { qr } from "../../src/lib/qr.js";

test("二维码：29 格见方，三个角是定位块，换个网址就不一样", () => {
  const grid = qr("http://192.168.1.8:8000");
  assert.equal(grid.length, 29);
  assert.ok(grid.every((row) => row.length === 29 && row.every((cell) => typeof cell === "boolean")));
  for (const [y, x] of [[0, 0], [0, 22], [22, 0]]) assert.ok(grid[y].slice(x, x + 7).every(Boolean));
  assert.notDeepEqual(grid, qr("http://192.168.1.9:8000"));
});

test("最长的内网地址也放得下，再长就说放不下", () => {
  assert.doesNotThrow(() => qr("http://255.255.255.255:65535"));
  assert.deepEqual([42, 84, 106, 122, 152, 180].map((n) => qr("x".repeat(n)).length), [29, 37, 41, 45, 49, 53]);
  assert.throws(() => qr("x".repeat(181)));
});
