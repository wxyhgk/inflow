import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import esbuild from "esbuild";
import { read, SRC } from "../registry.mjs";
import { cycle, folder, folders, imports } from "./graph.mjs";

// 三层，只能往下引用。没写在这里的目录都是功能。
const BASE = ["lib", "motion", "icons", "stage", "ui", "backdrops", "themes"];
const FORMS = ["forms"];
const SHELL = ["App.jsx", "main.jsx", "features.js", "styles"];
// 允许的例外，写成 "从 → 到"。目前没有。
const ALLOWED = [];

const PAUSED = ["twin"]; // 目录留着，先不登记
const features = folders.filter((name) => ![...BASE, ...FORMS, ...SHELL, ...PAUSED].includes(name));
const level = (name) => (BASE.includes(name) ? 0 : FORMS.includes(name) ? 1 : features.includes(name) ? 2 : 3);
const links = [...imports].flatMap(([from, all]) => all.map((to) => ({ from, to, a: folder(from), b: folder(to) })));

test("只往下引用，功能之间不互相引用", () => {
  const wrong = links
    .filter(({ a, b }) => a !== b && (level(b) > level(a) || (level(a) === 2 && level(b) === 2)))
    .map(({ from, to }) => `${from} → ${to}`);
  assert.deepEqual(wrong, ALLOWED);
});

test("没有环：文件之间没有，目录之间也没有", () => {
  assert.equal(cycle(imports), null);
  const between = new Map();
  for (const { a, b } of links) if (a !== b) between.set(a, [...(between.get(a) ?? []), b]);
  assert.equal(cycle(between), null);
  assert.deepEqual(cycle(new Map([["a", ["b"]], ["b", ["c"]], ["c", ["b"]]])), ["b", "c", "b"], "检查本身要查得出环");
});

test("功能只在 features.js 登记，外面只碰它的 index.js", () => {
  const into = links.filter(({ a, b }) => a !== b && level(b) === 2);
  assert.deepEqual(into.map(({ from, to }) => `${from} → ${to}`).sort(), features.map((name) => `features.js → ${name}/index.js`).sort());
});

// 打包一次；without 是假装已经删掉的功能
async function bundle(entry, without) {
  const missing = {
    name: "without",
    setup(build) {
      build.onLoad({ filter: /src\/features\.js$/ }, () => ({
        contents: read("features.js").split("\n").filter((line) => !new RegExp(`^import ${without} |^  ${without},$`).test(line)).join("\n"),
        loader: "js",
      }));
      build.onResolve({ filter: /^\./ }, ({ path, resolveDir }) =>
        join(resolveDir, path).startsWith(join(SRC, without, "/")) && !resolveDir.startsWith(join(SRC, without))
          ? { errors: [{ text: `${without} 已经删掉了，还有人引用它` }] }
          : undefined,
      );
    },
  };
  const { outputFiles } = await esbuild.build({
    entryPoints: [join(SRC, entry)],
    bundle: true,
    write: false,
    format: "esm",
    jsx: "automatic",
    logLevel: "silent",
    loader: { ".svg": "text", ".css": "empty" },
    plugins: without ? [missing] : [],
  });
  return outputFiles[0].text;
}

test("删掉任何一个功能和它的登记，其他的照常能构建", async () => {
  for (const name of features) await bundle("main.jsx", name);
});

test("登记的内容对得上：名字、地址、位置都没有写错或重复", async () => {
  const code = await bundle("features.js");
  const { FEATURES } = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
  assert.deepEqual(FEATURES.map((f) => f.id).sort(), [...features].sort());
  const routes = FEATURES.flatMap((f) => Object.entries(f.routes ?? {}));
  const names = routes.map(([name]) => name);
  assert.equal(new Set(names).size, names.length, "地址重复了");
  for (const [name, route] of routes) assert.equal(typeof route.view, "function", name);
  const places = [...imports.keys()].flatMap((path) => [...read(path).matchAll(/<Slot\b[^>]*?\bname="([^"]+)"/gs)].map((m) => m[1]));
  for (const { id, parts = {} } of FEATURES) {
    for (const [place, part] of Object.entries(parts)) {
      if (level(place.split(".")[0]) === 3 && !place.startsWith("page.")) continue; // 那个页面整个删掉了
      assert.ok(places.includes(place), `${id} 想放进 ${place}，但没有页面留这个位置`);
      assert.equal(typeof part, "function", `${id} ${place}`);
    }
  }
});

test("主页和导航的名字来自选中的形式，没有写死", () => {
  for (const path of imports.keys()) if (level(folder(path)) > 1) assert.doesNotMatch(read(path), /"小树"/, path);
});
