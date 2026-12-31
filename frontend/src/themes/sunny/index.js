import Backdrop from "../../backdrops/Weather.jsx";
import icons from "./icons.js";
import motion from "./motion.js";
import "./tokens.css";
import tree from "./tree.js";

// 没有写 hour，天色跟着钟点走：白天明亮，入夜变深
export default { id: "sunny", name: "晴天", swatch: ["#4BB4FF", "#FFC928", "#FF7FA0", "#3CCB7F", "#FF8A3D"], Backdrop, icons, tree, motion };
