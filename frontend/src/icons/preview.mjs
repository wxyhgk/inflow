// 预览：每枚图标画三种大小。需要本机已有的 rsvg-convert。THEME=dopamine 可以换主题。
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { frame } from "./frame.mjs";

const { default: look } = await import(`../themes/${process.env.THEME ?? "dusk"}/icons.js`);
const here = new URL(".", import.meta.url);
const [out, ...wanted] = process.argv.slice(2);
if (!out) throw new Error("用法：node preview.mjs <输出.png> [key…]");
const icons = JSON.parse(readFileSync(new URL("../../../shared/scenes.json", here)))
  .filter((i) => (wanted.length ? wanted.includes(i.key) : true))
  .filter((i) => existsSync(new URL(`art/${i.key}.svg`, here)));
const COLS = Math.min(6, icons.length);
const [W, H] = [232, 206];
const cells = icons.map(({ key, label }, n) => {
  const art = readFileSync(new URL(`art/${key}.svg`, here), "utf8");
  const at = (x, y, size, id) =>
    frame(art, `${key}${id}`, look(key)).replace("<svg ", `<svg x="${x}" y="${y}" width="${size}" height="${size}" `);
  return `<g transform="translate(${(n % COLS) * W} ${Math.floor(n / COLS) * H})">${at(12, 12, 150, "a")}${at(172, 28, 48, "b")}${at(180, 96, 32, "c")}<text x="87" y="188" fill="#F1F0EA" font-size="15" text-anchor="middle" font-family="PingFang SC">${label} ${key}</text></g>`;
});
const [w, h] = [COLS * W, Math.ceil(icons.length / COLS) * H];
const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#0A1118"/>${cells.join("")}</svg>`;
execFileSync("rsvg-convert", ["-o", out], { input: sheet });
console.log(`${icons.length} 枚 → ${out}`);
