// 打包不用服务器的演示版：node frontend/demo/build.mjs [输出目录]，默认 frontend/demo/dist
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import esbuild from "esbuild";

const root = resolve(import.meta.dirname, "..");
const out = resolve(process.argv[2] ?? join(root, "demo/dist"));
if (!out.endsWith("dist")) throw new Error("输出目录名必须以 dist 结尾");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await esbuild.build({
  entryPoints: [join(root, "demo/main.js")],
  outfile: join(out, "app.js"),
  bundle: true, minify: true, format: "esm", jsx: "automatic", target: "es2022",
  loader: { ".svg": "text" },
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "eof", logLevel: "info",
});
const mark = Date.now().toString(36); // 换新版时不用旧缓存
writeFileSync(join(out, "index.html"), readFileSync(join(root, "index.html"), "utf8").replace('"/app.css"', `"app.css?${mark}"`).replace('"/app.js"', `"app.js?${mark}"`));
writeFileSync(join(out, ".nojekyll"), "");
