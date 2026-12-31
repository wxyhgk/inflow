import { keep, recall } from "../lib/keep.js";

// 分开以后留下的东西，只记在这台设备上：谁的颜色、哪一类，没有文字。
export const KEPT = "lifelist.met";
const MOST = 24;

export const shelf = () => {
  const found = recall(KEPT);
  return Array.isArray(found) ? found : [];
};

// 同一次拼屏里同一种玩法只留一份，再来一次就换成新的
export function putOnShelf(meet, things) {
  if (!things.length) return;
  const rest = shelf().filter((one) => one.meet !== meet);
  keep(KEPT, [...things.map((thing) => ({ ...thing, meet })), ...rest].slice(0, MOST));
}
