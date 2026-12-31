// 从 shared/scenes.json 和 frontend/src/icons 生成 App 与小组件的图片资源。
// 用法：node ios/scripts/make-assets.mjs（需要本机已有 rsvg-convert）。生成物不要手改。
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { frame } from "../../frontend/src/icons/frame.mjs";
import { STYLE } from "../../frontend/src/forms/town/style.js";

const at = (path) => new URL(path, import.meta.url).pathname;
const catalog = JSON.parse(readFileSync(at("../../shared/scenes.json"), "utf8"));

// 五种颜色：[主色, 深色, 浅色]
const HUES = {
  orange: ["#FF8A3D", "#A84300", "#FFE9DA"],
  yellow: ["#FFC928", "#7A5700", "#FFF3C9"],
  green: ["#3CCB7F", "#0B6B3F", "#DDF6E7"],
  blue: ["#4BB4FF", "#0B5FA5", "#DDF0FF"],
  pink: ["#FF7FA0", "#B3234F", "#FFE4EB"],
};
const PARTNERS = {
  orange: ["blue", "yellow"], yellow: ["pink", "orange"], green: ["yellow", "pink"], blue: ["orange", "yellow"], pink: ["yellow", "orange"],
};
const GROUPS = {
  orange: "family run home music cook",
  yellow: "read city pet write study train",
  green: "sprout cycle trip camp plant health",
  blue: "hike swim ski skydive sea stars paint work",
  pink: "friend love birthday photo",
};

const looks = {
  dusk: () => ({
    sky: [["0", "#17323E"], [".45", "#4A6468"], [".78", "#D08A50"]],
    glow: ["#FFCB85", "#FFBF69"],
    rim: "#FFE2B4",
  }),
  dopamine: (key) => {
    const hue = Object.keys(GROUPS).find((name) => GROUPS[name].split(" ").includes(key)) ?? "green";
    const [main, deep, light] = HUES[hue];
    const [first, second] = PARTNERS[hue];
    return {
      sky: [["0", main], ["1", main]],
      glow: null,
      rim: null,
      swap: { "#0B141B": "#1B1D2A", "#14242D": deep, "#35505A": light, "#D9783F": HUES[first][0], "#FFBF69": HUES[second][0], "#FFF3DC": "#FFFFFF" },
    };
  },
};

function write(folder, name, svg, size) {
  const set = `${folder}/${name}.imageset`;
  mkdirSync(set, { recursive: true });
  execFileSync("rsvg-convert", ["-w", size, "-h", size, "-o", `${set}/${name}.png`], { input: svg });
  writeFileSync(`${set}/Contents.json`, JSON.stringify({ images: [{ idiom: "universal", filename: `${name}.png` }], info: { author: "xcode", version: 1 } }));
}

const info = JSON.stringify({ info: { author: "xcode", version: 1 } });
// 系统规定灵动岛里的图片不能比显示的位置大，所以小组件另有一套小图。
const targets = [[at("../App/Resources/Icons.xcassets"), 720], [at("../Island/Icons.xcassets"), 156]];
for (const [folder] of targets) {
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  writeFileSync(`${folder}/Contents.json`, info);
}
for (const { key } of catalog) {
  const art = readFileSync(at(`../../frontend/src/icons/art/${key}.svg`), "utf8");
  for (const [theme, look] of Object.entries(looks)) {
    const svg = frame(art, key, look(key));
    for (const [folder, size] of targets) write(folder, `${theme}-${key}`, svg, size);
  }
}

// App 图标：一盏灯，方形满底
const appIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B1722"/><stop offset=".7" stop-color="#6A4327"/><stop offset="1" stop-color="#0B1118"/></linearGradient><radialGradient id="g"><stop offset="0" stop-color="#FFE2B4"/><stop offset=".3" stop-color="#FFC478" stop-opacity=".55"/><stop offset="1" stop-color="#FFA050" stop-opacity="0"/></radialGradient></defs><rect width="96" height="96" fill="url(#s)"/><circle cx="48" cy="52" r="42" fill="url(#g)"/><path d="M48 0V34" stroke="#0A1219" stroke-width="2.4"/><circle cx="48" cy="52" r="18" fill="#FFF3DC"/></svg>`;
const icons = `${targets[0][0]}/AppIcon.appiconset`;
mkdirSync(icons, { recursive: true });
execFileSync("rsvg-convert", ["-w", "1024", "-h", "1024", "-b", "#0B1118", "-o", `${icons}/icon.png`], { input: appIcon });
writeFileSync(`${icons}/Contents.json`, JSON.stringify({ images: [{ idiom: "universal", platform: "ios", size: "1024x1024", filename: "icon.png" }], info: { author: "xcode", version: 1 } }));

copyFileSync(at("../../shared/scenes.json"), at("../App/Resources/scenes.json"));

// 岛屿小镇：算法原样拿来（版权声明在文件开头），沙滩和海的颜色按 Town.metal 里 Paint 的顺序排好
copyFileSync(at("../../lab/export/town.core.js"), at("../App/Resources/town.core.js"));
const { sand, deep, water } = STYLE;
const paint = [...sand, deep, ...water.day, ...water.night].flatMap((color) => [...[16, 8, 0].map((k) => ((color >> k) & 255) / 255), 1]);
writeFileSync(at("../App/Resources/town.json"), JSON.stringify(paint.map((k) => Math.round(k * 1e4) / 1e4)));
console.log(`${catalog.length} 枚图标 × ${Object.keys(looks).length} 个主题`);
