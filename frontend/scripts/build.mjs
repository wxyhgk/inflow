// 把 src/ 打包到 dist/。先在 frontend/ 运行 npm ci。
import { cpSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import esbuild from "esbuild";

const root = resolve(import.meta.dirname, "..");
const out = resolve(process.env.LIFELIST_DIST ?? join(root, "dist"));

if (out === root || !out.endsWith("dist")) throw new Error("输出目录名必须以 dist 结尾");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await esbuild.build({
  entryPoints: [join(root, "src/main.jsx")],
  outfile: join(out, "app.js"),
  bundle: true,
  minify: true,
  format: "esm",
  jsx: "automatic",
  target: "es2022",
  loader: { ".svg": "text" },
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "eof",
  logLevel: "info",
});
cpSync(join(root, "index.html"), join(out, "index.html"));
const size = gzipSync(readFileSync(join(out, "app.js"))).length;
console.log(`已输出到 ${out}，app.js 压缩后 ${Math.round(size / 1024)} KB`);
