// 标准答案：直接跑网页正在用的那几个模块。
import { readFileSync } from "node:fs";
const web = (path) => import(new URL(`../../../frontend/src/${path}`, import.meta.url));
const [{ model, plan }, { layout }, { Ground }, { signs }, { STYLE }, { spring }, { everything, doneThisYear }, { skyAt }] = await Promise.all(
  ["forms/town/core.js", "forms/island/layout.js", "forms/island/ground.js", "forms/town/signs.js", "forms/town/style.js", "forms/town/growth.js", "forms/items.js", "lib/sky.js"].map(web));
const KEYS = ["read", "run", "sea", "love", "cook", "sprout", "music", "camp"];
const seed = 2027;
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

const person = 7;
// 三个年份的事，打乱着给，有的没做，有的补记
const life = Array.from({ length: 30 }, (_, i) => ({ id: ((i * 7) % 30) + 1, title: `事${i}`, note: "", status: i % 5 ? "done" : "open", completed_on: i % 5 ? `${2024 + (i % 3)}-0${1 + (i % 9)}-11` : null, scene: { icon: KEYS[i % 8] } }));
const town = everything(life).map((i) => ({ id: i.id, key: i.scene.icon, title: i.title, done: i.status === "done" }));

// 牌子：同名的、没做的、太长的都有。镜头换成一个简单的投影，两边好比
const named = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, key: KEYS[i % 8], title: ["看海", "和老朋友一起去看了一场很久以前就想看的演出", "", "跑步"][i % 7] ?? `事${i}`, done: i % 6 !== 5 }));
const shelf = (near) => {
  const areas = plan("island", named, seed).areas;
  const pen = { measureText: (text) => ({ width: [...text].length * 11 }), beginPath() {}, roundRect() {}, fill() {}, arc() {}, fillText() {} };
  const stage = {
    signs: true, near, items: named, layout: { ...layout(named.length, named, seed), areas }, w: 402, h: 874, wide: false, middle: { x: 201, y: 400 }, form: {},
    camera: { project: ([x, y, z]) => ({ x: 201 + x * 22, y: 400 - y * 15 - z * 20 }) }, at: ({ x, y }) => ({ x: 201 + x * 40, y: 400 - y * 30, k: 40 }),
  };
  signs(({ name, color }) => ({ name, color })).draw(stage, pen);
  return stage.boards.map(({ x, y, w, h, text, area, item, dot, open }) => ({ box: [x, y, w, h], text, area: area?.land ?? null, item: item?.id ?? null, dot: dot ?? null, open: open ?? false }));
};
const hex = (text) => parseInt(text.slice(1), 16);

console.log(JSON.stringify({
  named, shelves: [false, true].map(shelf),
  sign: [hex(STYLE.sign.ink), hex(STYLE.sign.fill), STYLE.sign.area[1], STYLE.sign.title[1], STYLE.sign.most],
  person, life,
  everything: town.map((i) => i.id),
  thisYear: [2026, 2027].map((year) => doneThisYear(life, year).map((i) => i.id)),
  map: layout(town.length, town, person).spots.map(({ x, y, size }) => [x, y, size]),
  code: new URL("../../App/Resources/town.core.js", import.meta.url).pathname,
  fresh: read("../../App/Resources/town.core.js") === read("../../../lab/export/town.core.js"),
  seed,
  towns: [0, 1, 24, 109, 200].map((count) => {
    const items = Array.from({ length: count }, (_, i) => ({ id: i + 1, key: KEYS[i % 8], title: `事${i}`, done: i % 6 !== 5 }));
    const { positions, colors, indices, parts, lights } = model("island", items, seed);
    const map = layout(count, items, seed);
    const ground = new Ground(seed);
    ground.update(map);
    const every = Math.max(1, Math.floor(positions.length / 3000));
    return {
      items, points: positions.length / 3, corners: indices.length, parts: parts.length, lights: lights.length, every,
      sample: Array.from({ length: Math.floor(positions.length / every) }, (_, i) => positions[i * every]),
      tint: colors.reduce((sum, k) => sum + k, 0),
      spots: map.spots.map(({ x, y, size }) => [x, y, size]),
      areas: plan("island", items, seed).areas,
      bounds: [map.bounds.x, map.bounds.y, map.bounds.r],
      grass: Array.from(ground.tints).filter((_, k) => k % 7 === 0),
      shore: Array.from({ length: ground.count }, (_, k) => Math.round(ground.verts[k * 7 + 6] * 1e4) / 1e4),
    };
  }),
  skies: Array.from({ length: 49 }, (_, i) => skyAt(i / 2)).map(({ night, warm, turn }) => [night, warm, turn]),
  springs: Array.from({ length: 30 }, (_, i) => spring(i * 0.05)),
}));
