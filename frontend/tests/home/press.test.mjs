import assert from "node:assert/strict";
import { test } from "node:test";
import { blockTouchMenu, slidOff } from "../../src/home/press.js";

const ball = { left: 100, top: 600, width: 96, height: 96 };

test("手抖一下不算滑开，滑远了才算", () => {
  assert.equal(slidOff(ball, 148, 648), false);
  assert.equal(slidOff(ball, 205, 648), false);
  assert.equal(slidOff(ball, 148, 520), true);
});

test("只拦手指长按弹出的菜单，鼠标右键和输入框照常", () => {
  const menu = (pointerType, inInput) => {
    let blocked = false;
    blockTouchMenu({ pointerType, target: { closest: () => (inInput ? {} : null) }, preventDefault: () => (blocked = true) });
    return blocked;
  };
  assert.equal(menu("touch", false), true);
  assert.equal(menu("touch", true), false);
  assert.equal(menu("mouse", false), false);
});
