import assert from "node:assert/strict";
import { test } from "node:test";
import { files, read } from "../registry.mjs";

const sources = [...files(".", ".js"), ...files(".", ".jsx")];
const imports = (path) => [...read(path).matchAll(/(?:from|import)\s*\(?\s*"([^"]+)"/g)].map((m) => m[1]);

test("只有 ui 能用组件库，只有 ui 和 motion 能用动效库", () => {
  for (const path of sources) {
    for (const name of imports(path).filter((n) => !n.startsWith("."))) {
      if (/^react(-dom)?(\/|$)/.test(name)) continue;
      const allowed = name.startsWith("@base-ui/react") ? ["ui"] : name.startsWith("motion") ? ["ui", "motion"] : [];
      assert.ok(allowed.includes(path.split("/")[0]), `${path} 不该直接引用 ${name}`);
    }
  }
});

test("公共组件只从 ui/index.js 引用，每个组件都从那里导出", () => {
  for (const path of sources.filter((p) => !p.startsWith("ui/"))) {
    for (const name of imports(path).filter((n) => /\/ui\//.test(n))) assert.match(name, /\/ui\/index\.js$/, path);
  }
  const index = read("ui/index.js");
  for (const path of files("ui", ".jsx")) assert.ok(index.includes(`"./${path.slice(3)}"`), `${path} 没有导出`);
});
