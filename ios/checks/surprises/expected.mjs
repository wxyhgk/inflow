// 标准答案：直接跑网页的画法和规则。颜色取网页默认的那个主题。
import { readFileSync } from "node:fs";
const web = new URL("../../../frontend/src/", import.meta.url);
const read = (path) => readFileSync(new URL(path, web), "utf8");
const [{ planOf, TOYS, OPENING, growth }, { canWrap, madeOf, openedBy, fresh }] = await Promise.all([import(new URL("surprises/art/index.js", web)), import(new URL("surprises/surprises.js", web))]);

// 主题文件里有样式，node 读不了，从源码里取
const first = read("themes/index.jsx").match(/THEMES = \[(\w+)/)[1];
const swatch = JSON.parse(read(`themes/${first}/index.js`).match(/swatch: (\[.*?\])/)[1]);
let tree = read(`themes/${first}/tree.js`);
const other = tree.match(/export \{ default \} from "\.\.\/(\w+)\/tree\.js"/);
if (other) tree = read(`themes/${other[1]}/tree.js`);
const color = (name) => tree.match(new RegExp(`\\b${name}: "(#\\w+)"`))[1];
const palette = { hues: swatch, ink: color("line"), light: color("word"), warm: color("bit"), green: JSON.parse(tree.match(/leaves: (\[.*?\])/)[1])[1] };

const people = [{ user: { id: 13, display_name: "阿舟" }, state: "together" }, { user: { id: 14, display_name: "小木" }, state: "together" }];
const bond = { id: 3, kind: "family", name: "", state: "together", put_away: false, people, items: [] };
const me = { id: 1, display_name: "林晚" };
const made = (id, by, opened_by, made_of) => ({ id, made_by: { id: by, display_name: "某人" }, opened_by, inside: made_of ? { form: "kite", name: "一只风筝", seed: 1, made_of } : null });
const part = (title, by) => ({ title, by, icon: "sea" });
const all = [
  made(1, 1, [1, 13], [part("看海", 1), part("弹琴", 13)]),
  made(2, 13, [1, 13, 14], [part("看海", 99)]),
  made(3, 14, [1], []),
  made(4, 13, []),
  made(5, 1, []),
];

console.log(JSON.stringify({
  palette, me, bond, all,
  plans: Object.keys(TOYS).flatMap((form) => [1, 7919, 424242, 2147483647].map((seed) => ({ form, seed, plan: { ...planOf(form, seed, palette), clouds: planOf(form, seed, palette).clouds ?? null } }))),
  opening: OPENING,
  growth: [0.5, 0.7, 0.9, 1.1, 1.5, 2.1].map(growth),
  words: all.filter((s) => s.inside).map((s) => madeOf(s.inside, me, bond)),
  others: all.map((s) => openedBy(s, bond)),
  can: [canWrap([], bond), canWrap(all.slice(0, 2), bond), canWrap(all, bond)],
  first: fresh(all, me, bond, []).id,
}));
