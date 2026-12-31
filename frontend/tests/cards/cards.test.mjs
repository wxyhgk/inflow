import assert from "node:assert/strict";
import test from "node:test";
import { apart, mark, merged, nextAsk, nextFresh, pieces } from "../../src/cards/cards.js";

const copied = (text) => pieces(text).filter((p) => p.copy).map((p) => p.text);

test("微信号、电话、邮箱单独拿出来，拼回去一个字不少", () => {
  assert.deepEqual(copied("微信xiaoman_88，爱爬山"), ["xiaoman_88"]);
  assert.deepEqual(copied("电话 138 0013 8000 或 +86-13900139000"), ["138 0013 8000", "+86-13900139000"]);
  assert.deepEqual(copied("QQ 10001，me.li@example.com。"), ["10001", "me.li@example.com"]);
  assert.deepEqual(copied("13800138000abc"), ["13800138000abc"]);
  assert.deepEqual(copied("周六 8 点爬山，2026 年见"), []);
  for (const text of ["", "爱爬山", "微信xiaoman_88，爱爬山", "a@b.co 1 2 3 4 5 6"]) {
    assert.equal(pieces(text).map((p) => p.text).join(""), text);
  }
});

const entry = (id, state, told = false) => ({ user: { id }, state, told, at: `t${id}` });

test("每次只弹一回：服务记过的、这个页面弹过的都跳过", () => {
  const people = [entry(1, "asking", true), entry(2, "asking"), entry(3, "swapped"), entry(4, "waiting")];
  assert.equal(nextAsk(people, new Set()).user.id, 2);
  assert.equal(nextFresh(people, new Set()).user.id, 3);
  assert.equal(nextAsk(people, new Set([mark(people[1])])), undefined);
  assert.equal(nextFresh([entry(3, "swapped", true)], new Set()), undefined);
  assert.equal(nextAsk(null, new Set()), undefined);
  // 收回以后又换一次，是另一回
  assert.equal(nextFresh([{ ...entry(3, "swapped"), at: "later" }], new Set([mark(entry(3, "swapped"))])).at, "later");
});

test("接口刚回来的那条换掉原来的", () => {
  const people = [entry(1, "waiting"), entry(2, "asking")];
  assert.deepEqual(merged(people, entry(2, "swapped")).map((p) => [p.user.id, p.state]), [[2, "swapped"], [1, "waiting"]]);
});

test("两张摆在一起，颜色总分得开", () => {
  const hue = (h) => (h >= 240 && h < 330 ? h - 220 : h);
  const gap = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
  for (let a = 0; a < 360; a += 5) for (let b = 0; b < 360; b += 5) assert.ok(gap(hue(apart(a, b, hue)), hue(b)) >= 50, `${a} ${b}`);
  assert.equal(apart(200, 20, hue), 200);
});
