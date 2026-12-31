import assert from "node:assert/strict";
import { test } from "node:test";
import catalog from "../../../shared/scenes.json" with { type: "json" };
import { frame } from "../../src/icons/frame.mjs";
import * as acts from "../../src/stage/acts/index.js";
import * as layers from "../../src/stage/layers/index.js";
import { motionVars } from "../../src/motion/index.js";
import { files, forms, read, themes } from "../registry.mjs";

const [first] = themes;
const tokens = (css) => [...css.matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1]).sort();
const names = tokens(first.css.split("\n}")[0]);
const shape = (value) => (Array.isArray(value) ? "list" : typeof value);
const COLOR = /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\((?!var\()/i;

test("默认主题是晴天", () => {
  assert.match(read("themes/index.jsx"), /THEMES = \[sunny,/);
  assert.match(read("../index.html"), /data-theme="sunny"/);
});

for (const theme of themes) {
  test(`${theme.id}：已登记，变量、动效、画布配色和其它主题一一对应`, () => {
    assert.match(read("themes/index.jsx"), new RegExp(`from "\\./${theme.id}/index\\.js"`));
    assert.match(theme.css, new RegExp(`:root\\[data-theme="${theme.id}"\\]`));
    const [whole, ...again] = theme.css.split("\n}");
    assert.deepEqual(tokens(whole), names);
    // 钟点没有定死的主题，夜里要另有一套；后面几段只能改已有的变量
    if (!/hour: \d/.test(theme.index)) assert.match(theme.css, /\[data-sky="night"\]/);
    again.flatMap(tokens).forEach((name) => assert.ok(names.includes(name), name));
    assert.deepEqual(Object.keys(theme.motion).sort(), Object.keys(first.motion).sort());
    const colors = ({ tree }) => Object.entries(tree.colors).map(([k, v]) => [k, shape(v)]).sort();
    assert.deepEqual(colors(theme), colors(first));
    for (const key of ["leaves", "waves"]) assert.equal(theme.tree.colors[key].length, 3);
  });

  test(`${theme.id}：用到的层和幕都存在`, () => {
    theme.tree.layers.forEach((layer) => assert.ok(Object.values(layers).includes(layer), layer?.id));
    theme.tree.timeline.forEach((entry) => assert.ok(Object.values(acts).includes(entry.act ?? entry)));
    assert.ok(theme.tree.layers.includes(layers.acts), "没有 acts 层，时间线不会画出来");
  });

  test(`${theme.id}：每枚图标都能上色`, () => {
    for (const { key } of catalog) {
      const svg = frame(read(`icons/art/${key}.svg`), key, theme.icons(key));
      assert.doesNotMatch(svg, /undefined|null|NaN/, key);
    }
  });
}

test("样式里没有写死的颜色，用到的变量都有定义", () => {
  const known = new Set([
    ...tokens(first.css),
    ...motionVars(first.motion, false).map(([name]) => name),
    // 组件库在运行时给的
    "--anchor-width", "--available-height", "--transform-origin",
  ]);
  const sheets = files(".", ".css").filter((path) => !path.startsWith("themes/"));
  assert.ok(sheets.length > 5);
  const own = new Set(sheets.flatMap((path) => tokens(read(path))));
  own.add("--hue"); // 头像组件写在 style 里
  for (const path of sheets) {
    const css = read(path).replace(/\/\*.*?\*\//gs, "");
    assert.doesNotMatch(css, COLOR, path);
    for (const [, name] of css.matchAll(/var\((--[\w-]+)/g)) assert.ok(known.has(name) || own.has(name), `${path} 用了没定义的 ${name}`);
  }
});

test("画面和组件的代码里也没有写死的颜色", () => {
  const drawn = ["stage", "forms", "ui", "home", "memory", "say", "device", "motion", "backdrops", "bonds", "surprises"];
  for (const path of [...files(".", ".js"), ...files(".", ".jsx"), "icons/frame.mjs", "icons/art.js"]) {
    if (!drawn.includes(path.split("/")[0]) && !path.startsWith("icons/")) continue;
    if (path === "forms/town/style.js") continue; // 小镇的配色都在这一处
    const code = read(path).replace(/\/\/.*$/gm, "").replaceAll("rgb(${", "");
    assert.doesNotMatch(code, COLOR, path);
  }
  assert.ok(forms.length > 1);
});

// 字压在底色上看不看得清
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

test("晴天：白天的字在天空的每种颜色上、夜里的字在夜空上都看得清", () => {
  const { css } = themes.find((theme) => theme.id === "sunny");
  const [day, night] = css.split("\n}");
  const value = (part, name) => part.match(new RegExp(`--${name}: ([^;]+);`))[1];
  const colors = (text) => text.match(/#[\da-f]{6}/g);
  const skies = ["sky-day", "sky-warm", "sky-wet"].flatMap((name) => colors(value(day, name)));
  for (const sky of [...skies, value(day, "night"), value(day, "solid")]) {
    assert.ok(contrast(value(day, "ink"), sky) > 6, `正文在 ${sky} 上`);
    assert.ok(contrast(value(day, "ink-2"), sky) > 4.5, `次要的字在 ${sky} 上 ${contrast(value(day, "ink-2"), sky)}`);
  }
  for (const name of ["lake", "dawn", "danger", "sim", "glow-ink"]) assert.ok(contrast(value(day, name), value(day, "night")) > 4.5, name);
  for (const part of [day, night]) assert.ok(contrast(value(part, "on-glow"), value(day, "glow")) > 4.5);
  for (const sky of colors(value(day, "sky-night"))) assert.ok(contrast(value(night, "ink"), sky) > 6, sky);
});
