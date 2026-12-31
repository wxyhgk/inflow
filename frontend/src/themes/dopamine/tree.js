import { bloom, climb, picture, seed, shatter } from "../../stage/acts/index.js";
import { acts, lamps, orb, sparks, veil, words } from "../../stage/layers/index.js";

// 画布的颜色、用哪些层、演哪些幕。写法见 src/tree/stage.js。
export default {
  font: '"PingFang SC", "Noto Sans CJK SC", sans-serif',
  colors: {
    glow: [[0, "rgba(255,243,201,1)"], [0.18, "rgba(255,201,40,.45)"], [0.5, "rgba(255,127,160,.14)"], [1, "rgba(255,127,160,0)"]],
    line: "#0F1226",
    leaves: ["#0B6B3F", "#3CCB7F", "#FF7FA0"],
    word: "#FFFFFF",
    bit: "#FFC928",
    spark: "#4BB4FF",
    ring: "#FF7FA0",
    waves: ["rgba(255,201,40,.85)", "rgba(255,127,160,.7)", "rgba(75,180,255,.6)"],
    orb: [[0, "#FFFFFF"], [0.5, "#FFC928"], [1, "#FF8A3D"]],
    veil: "#0A0C16",
    galaxy: { dust: ["#FF8FB8", "#FFC46B", "#8FD8FF", "#B79BFF", "#7FE8C4", "#FFFFFF"], heart: "#FFE9B8" },
  },
  layers: [lamps, veil, words, acts, orb, sparks],
  timeline: [shatter, { act: picture, seconds: 1.4 }, seed, { act: climb, seconds: 1.4 }, bloom],
};
