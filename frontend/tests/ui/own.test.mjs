import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { COLORS, ownLook } from "../../src/ui/own.js";

const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

test("同一个人总是一个样子，任何色相都有颜色", () => {
  const me = { id: 7, avatar_hue: 200 };
  assert.deepEqual(ownLook(me), ownLook(me));
  for (const hue of [0, 59.9, 60, 187, 359, 360, -10]) assert.match(ownLook({ id: 1, avatar_hue: hue })["--glow"], /^var\(--own-[1-6]\)$/);
  assert.equal(new Set(Array.from({ length: 24 }, (_, id) => JSON.stringify(ownLook({ id, avatar_hue: id * 60 })))).size, 12);
});

test("每种颜色上的字，在每个主题里都看得清", () => {
  const themes = new URL("../../src/themes/", import.meta.url);
  for (const name of readdirSync(themes, { withFileTypes: true }).filter((one) => one.isDirectory())) {
    const css = readFileSync(new URL(`${name.name}/tokens.css`, themes), "utf8");
    const inks = [...css.matchAll(/--on-glow:\s*(#[0-9a-f]{6})/g)].map((m) => m[1]);
    const colors = [...css.matchAll(/--own-\d:\s*(#[0-9a-f]{6})/g)].map((m) => m[1]);
    assert.ok(inks.length && colors.length === COLORS, name.name);
    for (const ink of inks) for (const color of colors) assert.ok(contrast(color, ink) >= 4.5, `${name.name} ${color} ${ink}`);
  }
});
