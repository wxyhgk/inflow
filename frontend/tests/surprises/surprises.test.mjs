import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { drawBox, drawToy, growth, OPENING, paletteOf, planOf, TOYS } from "../../src/surprises/art/index.js";
import { canWrap, fresh, madeOf, mark, openedBy } from "../../src/surprises/surprises.js";
import { read, SRC, themes } from "../registry.mjs";

const me = { id: 1, display_name: "晚晚" };
const zhou = { id: 2, display_name: "阿舟" };
const bond = { id: 7, people: [{ user: zhou, state: "together" }] };

test("一句话说清是用哪两件事做的，藏起来的不说", () => {
  const a = { title: "看海", by: 1 };
  const b = { title: "学游泳", by: 2 };
  assert.equal(madeOf({ made_of: [a, b] }, me, bond), "它是用我的「看海」和 阿舟 的「学游泳」做的。");
  assert.equal(madeOf({ made_of: [b] }, me, bond), "它是用 阿舟 的「学游泳」做的。");
  assert.equal(madeOf({ made_of: [{ title: "旧事", by: 9 }] }, me, bond), "它是用「旧事」做的。");
  assert.doesNotMatch(madeOf({ made_of: [] }, me, bond), /「|undefined/);
});

test("上一份有别人拆开了，才能准备下一份；提醒只有一次", () => {
  const s = (id, by, opened_by, inside = null) => ({ id, made_by: by, opened_by, inside });
  assert.equal(canWrap([], bond), true);
  assert.equal(canWrap([s(1, me, [1])], bond), false, "自己拆了不算");
  assert.equal(canWrap([s(1, me, [2])], bond), true);
  assert.deepEqual(openedBy(s(1, me, [1, 2]), bond), ["阿舟"]);
  assert.equal(fresh([s(1, me, []), s(2, zhou, [], {}), s(3, zhou, [])], me, bond, []).id, 3);
  assert.equal(fresh([s(3, zhou, [])], me, bond, [mark(me, bond, { id: 3 })]), undefined);
});

// 记下每一笔的假画布
function canvas() {
  const log = [];
  const check = (args) => args.forEach((v) => typeof v === "number" && assert.ok(Number.isFinite(v), `不是数：${args}`));
  const g = new Proxy(
    { createLinearGradient: () => ({ addColorStop: (at, color) => assert.match(color, /^#[\da-f]{6}([\da-f]{2})?$/i) }) },
    {
      get: (own, key) => (key === "createRadialGradient" ? own.createLinearGradient : (own[key] ?? ((...args) => (check(args), log.push([key, ...args]))))),
      set: (own, key, value) => (check([value]), log.push([key, typeof value === "object" ? "渐变" : value]), true),
    },
  );
  return { g, log };
}
const palette = paletteOf({ swatch: ["#4BB4FF", "#FFC928", "#FF7FA0"], tree: themes[0].tree });
const picture = (form, seed, t = 1, icons = [{ key: "a" }, { key: "b" }]) => {
  const { g, log } = canvas();
  drawToy(g, form, planOf(form, seed, palette), t, icons);
  return log;
};

test("后端会给的每一种都画得出来，一种一个文件", () => {
  const backend = readFileSync(join(SRC, "../../backend/app/services/surprises.py"), "utf8");
  const forms = [...backend.match(/FORMS = \{(.*?)\}/s)[1].matchAll(/"(\w+)":/g)].map((m) => m[1]);
  assert.deepEqual(Object.keys(TOYS).sort(), forms.sort());
  assert.deepEqual(readdirSync(join(SRC, "surprises/art/toys")).map((f) => f.replace(".js", "")).sort(), forms);
});

for (const form of Object.keys(TOYS)) {
  test(`${form}：同一个种子一模一样，换一个就不同，会动，两件事的图标都在里面`, () => {
    assert.deepEqual(picture(form, 42), picture(form, 42));
    const looks = new Set(Array.from({ length: 20 }, (_, seed) => JSON.stringify(picture(form, seed))));
    assert.equal(looks.size, 20);
    assert.notDeepEqual(picture(form, 42, 1), picture(form, 42, 1.5));
    const icons = picture(form, 42).filter(([name]) => name === "drawImage").map(([, image]) => image.key);
    assert.deepEqual(icons.sort(), ["a", "b"]);
    picture(form, 42, 1, []); // 那两件事都藏起来了，也画得出来
    for (let seed = 0; seed < 60; seed++) picture(form, seed * 991, seed);
  });
}

test("拆开：先是盒子，再长出小物，最后停在原样大小", () => {
  const plan = planOf(null, 3, palette);
  for (let since = 0; since <= OPENING; since += 0.05) drawBox(canvas().g, plan, { since });
  drawBox(canvas().g, plan, {});
  assert.equal(growth(0.3), 0);
  assert.ok(Math.max(...Array.from({ length: 40 }, (_, i) => growth(i * 0.05))) > 1.05, "要冲过头再弹回来");
  assert.ok(Math.abs(growth(OPENING) - 1) < 0.02);
});

test("不用图片素材，也写明没有接商家", () => {
  assert.match(read("surprises/Surprises.jsx"), /由算法生成，没有接商家/);
  for (const path of ["art/index.js", "art/pen.js", "art/box.js"]) assert.doesNotMatch(read(`surprises/${path}`), /\.(png|jpe?g|svg|webp)|https?:/);
});
