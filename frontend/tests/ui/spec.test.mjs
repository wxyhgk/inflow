// 守着 docs/DESIGN.md 的「界面规范」。
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const src = new URL("../../src/", import.meta.url);
// 还没按规范收的目录。收好一个就从这里删掉一个。
const LATER = ["bonds", "bots", "cards", "home", "live", "mylink", "twin", "wall"];
const sheets = readdirSync(src, { recursive: true })
  .filter((name) => name.endsWith(".css") && !name.startsWith("themes/") && !LATER.includes(name.split("/")[0]))
  .map((name) => ({ name, css: readFileSync(new URL(name, src), "utf8").replace(/\/\*[\s\S]*?\*\//g, "") }));

// [选择器, 声明]，不管外面套的 @media
const rules = (css) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => [selector.trim(), body]);

test("字号只用那几档；圆屏里的字是硬件，除外", () => {
  for (const { name, css } of sheets)
    for (const [selector, body] of rules(css)) {
      if (name === "device/device.css" && selector.startsWith(".sw-")) continue;
      for (const [line] of body.matchAll(/\bfont(?:-size)?:[^;]+/g)) assert.doesNotMatch(line, /\d(?:px|rem|em|vw)/, `${name} ${selector}：${line}`);
    }
});

test("输入框的样子只在 ui.css 里写", () => {
  for (const { name, css } of sheets.filter((one) => one.name !== "ui/ui.css"))
    for (const [selector, body] of rules(css))
      if (/\b(?:input|textarea)\b/.test(selector)) assert.doesNotMatch(body, /\b(?:border|background|padding|font)[\w-]*:(?! inherit)/, `${name} ${selector}`);
});
