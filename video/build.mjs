// 打包影片页面：node video/build.mjs 输出目录
import { cpSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import esbuild from "../frontend/node_modules/esbuild/lib/main.js";
const here = import.meta.dirname;
const out = process.argv[2] ?? join(here, "out");
mkdirSync(out, { recursive: true });
await esbuild.build({ entryPoints: [join(here, "src/film.js")], outfile: join(out, "film.js"), bundle: true, format: "esm", jsx: "automatic", target: "es2022", loader: { ".svg": "text" }, nodePaths: [join(here, "../frontend/node_modules")], define: { "process.env.NODE_ENV": '"production"' }, logLevel: "warning" });
cpSync(join(here, "index.html"), join(out, "index.html"));
