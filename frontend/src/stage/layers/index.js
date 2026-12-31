export { lamps } from "./lamps.js";
export { orb } from "./orb.js";
export { sparks } from "./sparks.js";
export { veil } from "./veil.js";
export { words } from "./words.js";

// 时间线上正在演的几幕画在哪一层，由它在 layers 里的位置决定。
export const acts = { id: "acts", draw: (stage, g, dt) => stage.drawActs(g, dt) };
