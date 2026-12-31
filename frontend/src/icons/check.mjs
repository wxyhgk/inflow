import { existsSync, readFileSync } from "node:fs";

const here = new URL(".", import.meta.url);
const all = JSON.parse(readFileSync(new URL("../../../shared/scenes.json", here))).map((i) => i.key);
const keys = process.argv.length > 2 ? process.argv.slice(2) : all;
const TAGS = new Set("g path circle ellipse rect line polyline polygon".split(" "));
const COLORS = new Set("#0B141B #14242D #35505A #D9783F #FFBF69 #FFF3DC none".split(" "));
const ATTRS = new Set(
  "d cx cy r rx ry x y x1 y1 x2 y2 width height points fill stroke stroke-width stroke-linecap stroke-linejoin transform data-light".split(" "),
);
let bad = 0;

for (const key of keys) {
  const file = new URL(`art/${key}.svg`, here);
  const problems = [];
  if (!all.includes(key)) problems.push("不在 shared/scenes.json 里");
  if (!existsSync(file)) problems.push("缺少文件");
  else {
    const art = readFileSync(file, "utf8").trim();
    if (!/^<g>[\s\S]*<\/g>$/.test(art)) problems.push("根元素应是不带属性的 <g>");
    const tags = [...art.matchAll(/<([a-zA-Z!][\w-]*)([^>]*)>/g)];
    const shapes = tags.filter((t) => t[1] !== "g");
    for (const [, name, attrs] of tags) {
      if (!TAGS.has(name)) problems.push(`不允许 <${name}>`);
      for (const [, attr, value] of attrs.matchAll(/([\w-]+)="([^"]*)"/g)) {
        if (!ATTRS.has(attr)) problems.push(`不允许属性 ${attr}`);
        if ((attr === "fill" || attr === "stroke") && !COLORS.has(value)) problems.push(`颜色 ${value} 不在色板里`);
        if (attr === "stroke-width" && (value < 2.5 || value > 5)) problems.push(`线宽 ${value} 应在 2.5–5`);
      }
      if (name !== "g" && !/\bfill="/.test(attrs)) problems.push(`<${name}> 没写 fill`);
    }
    if (shapes.length > 14) problems.push(`${shapes.length} 个元素，最多 14`);
    const lights = shapes.filter((t) => /data-light/.test(t[2]));
    const pale = (art.match(/#FFF3DC/g) ?? []).length;
    if (lights.length !== 1 || pale !== 1 || !/#FFF3DC/.test(lights[0][2])) problems.push("应恰好有一处光");
    if ((art.match(/#D9783F|#FFBF69/g) ?? []).length > 2) problems.push("受光面最多两块");
  }
  if (problems.length) bad++;
  console.log(problems.length ? `✗ ${key}: ${[...new Set(problems)].join("；")}` : `✓ ${key}`);
}
process.exitCode = bad ? 1 : 0;
