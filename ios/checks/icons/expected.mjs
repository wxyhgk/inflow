import { readFileSync } from "node:fs";
import { iconFor } from "../../../frontend/src/icons/match.js";
const scenes = JSON.parse(readFileSync(new URL("../../../shared/scenes.json", import.meta.url), "utf8"));
const lines = [
  "第一次一个人爬上了山顶", "和老朋友去了一趟泉州", "学会弹一首完整的吉他曲", "给外婆做了一顿饭", "跑完了人生第一个十公里", "在海边等到了一次日落",
  "全家一起跳伞", "发了一会儿呆", "读完一本书又去跑步", "", ...scenes.flatMap((s) => s.words.flatMap((w) => [w, `我终于${w}了`])),
];
console.log(JSON.stringify(Object.fromEntries(lines.map((line) => [line, iconFor(line)]))));
