// 把两个样片页各打成一个文件，双击就能看：index.html 是地图，samples.html 是动画。用的是 frontend/ 里已经装好的 esbuild。
//   node lab/build.mjs
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const here = import.meta.dirname;
const esbuild = createRequire(join(here, "../frontend/package.json"))("esbuild");
// 用到的开源代码，版权声明跟着成品走
const licenses = readdirSync(join(here, "licenses")).map((name) => `${name}\n\n${readFileSync(join(here, "licenses", name), "utf8")}`).join("\n\n");

for (const [entry, shell, output] of [["town.js", "town.html", "index.html"], ["main.js", "page.html", "samples.html"]]) {
  const { outputFiles } = await esbuild.build({
    entryPoints: [join(here, "gallery", entry)],
    bundle: true, minify: true, write: false, format: "iife", target: "es2022", legalComments: "inline", loader: { ".svg": "text" },
  });
  const script = outputFiles[0].text.replaceAll("</script", "<\\/script");
  const page = readFileSync(join(here, "gallery", shell), "utf8").replace("</head>", () => `<!--\n${licenses.replaceAll("--", "- -")}\n-->\n</head>`);
  writeFileSync(join(here, output), page.replace("/*SCRIPT*/", () => script));
  console.log(`lab/${output} ${Math.round((page.length + script.length) / 1024)} KB`);
}

// 给 iOS：没有网页也能跑的一份。JavaScriptCore 里 evaluateScript 之后用全局的 LifeTown
await esbuild.build({ entryPoints: [join(here, "../frontend/src/forms/town/core.js")], outfile: join(here, "export/town.core.js"), bundle: true, minify: true, format: "iife", globalName: "LifeTown", target: "es2020", banner: { js: `/*\n${licenses.replaceAll("*/", "* /")}\n*/` } });
