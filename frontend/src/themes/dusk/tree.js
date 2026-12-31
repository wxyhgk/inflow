import { bloom, climb, picture, seed, shatter } from "../../stage/acts/index.js";
import { acts, lamps, orb, sparks, veil, words } from "../../stage/layers/index.js";

// 画布的颜色、用哪些层、演哪些幕。写法见 src/stage/stage.js。
export default {
  font: '"Songti SC", "Noto Serif CJK SC", serif',
  colors: {
    glow: [[0, "rgba(255,226,180,1)"], [0.18, "rgba(255,196,120,.5)"], [0.5, "rgba(255,160,80,.13)"], [1, "rgba(255,150,70,0)"]],
    line: "#0A1219",
    leaves: ["#101D24", "#26444A", "#D9783F"],
    word: "#FFF3DC",
    bit: "#FFE2B4",
    spark: "#FFD08A",
    ring: "#FFD9A0",
    waves: ["rgba(255,206,140,.75)", "rgba(255,180,106,.55)", "rgba(255,154,72,.35)"],
    orb: [[0, "#FFF6E4"], [0.6, "#FFDFA9"], [1, "#F3A65A"]],
    veil: "#050A0F",
    galaxy: { dust: ["#FFC48A", "#FFDFA9", "#9CC7CF", "#D98F6A", "#7FB0A8", "#FFF3DC"], heart: "#FFE2B4" },
  },
  layers: [lamps, veil, words, acts, orb, sparks],
  timeline: [shatter, picture, seed, climb, bloom],
};
