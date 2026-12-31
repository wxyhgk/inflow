// 三种玩法共用的多巴胺配色和颜色运算。几块屏要连成一个画面，所以不跟着各自的主题走。
export const C = {
  pink: "#ff7fa0", blue: "#4bb4ff", gold: "#ffc928", hot: "#ffdb6b", orange: "#ff8a3d", green: "#3ccb7f",
  white: "#fffaf0", ink: "#17305c", sand: "#ffebbd", wet: "#f2cd92", grass: "#a8e378", leaf: "#43c07b", pine: "#2c9a72",
  trunk: "#8d5f46", road: "#f6e6cb", shade: "#4a3a86", stone: "#a7a5c6",
};
// 每块屏一种，按进来的先后；后端的 tint 就是这里的第几个
export const TINTS = [C.orange, C.blue, C.green, C.pink, C.gold, "#2fc4c4", "#ff6f61", "#2f6fe6"];
export const HAIR = ["#5a3b2e", "#2b2f4a", "#3d2a4f", "#8a8fa8"];
export const MEADOW = ["#ffd98a", "#bfe0ff", "#c8f0a8", "#ffc2d4", "#ffe08a", "#b8f0ea", "#ffd0a8", "#c4d8ff"];

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export function mix(a, b, t) {
  const [p, q] = [rgb(a), rgb(b)];
  return `#${p.map((v, i) => Math.round(lerp(v, q[i], clamp(t))).toString(16).padStart(2, "0")).join("")}`;
}
export const lit = (c, k) => (k > 0 ? mix(c, "#ffffff", k) : mix(c, C.shade, -k));
export const alpha = (c, a) => `rgb(${rgb(c).join(" ")} / ${clamp(a)})`;
export const dark = (a) => alpha("#261e60", a);
