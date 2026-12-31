// 小物怎么画，全在这个目录里，页面只用下面三样：planOf、drawToy、drawBox。
// 想换一套画法（比如换成 3D），保持这三个名字就行。
//
// 每种小物一个文件（toys/），导出 { plan(dice) 自己的形状, draw(g, p, t, [图标一, 图标二]) }；
// 颜色、纹样、快慢由 planOf 按 seed 定好放在 p 里。文件名就是后端给的 form。
import { rng } from "../../lib/random.js";
import { between, pick, PATTERNS, shuffle, TAU } from "./pen.js";
import clock from "./toys/clock.js";
import kite from "./toys/kite.js";
import lantern from "./toys/lantern.js";
import music_box from "./toys/music_box.js";
import paper_boat from "./toys/paper_boat.js";
import snow_globe from "./toys/snow_globe.js";
import star from "./toys/star.js";
import tiny_house from "./toys/tiny_house.js";

export { drawBox, growth, OPENING } from "./box.js";
export const TOYS = { lantern, music_box, snow_globe, paper_boat, tiny_house, kite, star, clock };

// 颜色取自主题：hues 轮着用，ink 是暗的一头，light 是亮的一头
export const paletteOf = ({ swatch, tree: { colors } }) => ({
  hues: swatch,
  ink: colors.line,
  light: colors.word,
  warm: colors.bit,
  green: colors.leaves[1],
});

// 同一个 form 和 seed 每次都一样。没有 form 时只定盒子的颜色和纹样。
export function planOf(form, seed, palette) {
  const dice = rng(seed);
  const hues = shuffle(dice, palette.hues);
  return {
    ...palette,
    colors: [hues[0], hues[1], hues[2 % hues.length]],
    pattern: pick(dice, Object.keys(PATTERNS)),
    size: between(dice, 13, 24),
    angle: between(dice, -0.8, 0.8),
    tempo: between(dice, 0.75, 1.3),
    confetti: Array.from({ length: 34 }, (_, k) => ({ angle: between(dice, -Math.PI, 0) + between(dice, -0.3, 0.3), speed: between(dice, 50, 125), spin: between(dice, -2, 2), size: between(dice, 3, 6), k })),
    phase: between(dice, 0, TAU),
    ...TOYS[form]?.plan(dice),
  };
}

export const drawToy = (g, form, plan, t, icons) => TOYS[form].draw(g, plan, t + plan.phase, icons);
