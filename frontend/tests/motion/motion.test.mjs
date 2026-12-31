import assert from "node:assert/strict";
import { test } from "node:test";
import { motionVars } from "../../src/motion/index.js";
import { files, read } from "../registry.mjs";

const vars = (...given) => Object.fromEntries(motionVars(...given));

test("弹簧换成时长和曲线，固定的时长原样写出", () => {
  const result = vars({ press: { stiffness: 195, damping: 10 }, fade: { time: 0.4, ease: [0.2, 0, 0, 1] }, loop: { time: 1 } }, false);
  assert.match(result["--press-time"], /^\d+ms$/);
  assert.match(result["--press-ease"], /^linear\(0,.*1\.\d+.*, 1\)$/); // 冲过头再回来，才有弹性
  assert.deepEqual([result["--fade-time"], result["--fade-ease"]], ["0.4s", "cubic-bezier(0.2,0,0,1)"]);
  assert.equal(result["--loop-ease"], "linear");
});

test("减少动态效果时所有时长归零", () => {
  assert.equal(vars({ press: { stiffness: 195, damping: 10 } }, true)["--press-time"], "0s");
});

test("时长和曲线只来自主题，减少动态效果只在 src/motion 里判断", () => {
  for (const path of files(".", ".css")) {
    assert.doesNotMatch(read(path), /(?<![\w-])\d*\.?\d+m?s\b|cubic-bezier|prefers-reduced-motion/, path);
  }
  for (const path of [...files(".", ".js"), ...files(".", ".jsx")]) {
    if (!path.startsWith("motion/")) assert.doesNotMatch(read(path), /prefers-reduced-motion/, path);
  }
});
