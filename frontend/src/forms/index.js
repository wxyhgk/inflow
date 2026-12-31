// 做过的事长成什么样。形式和主题互不相干，可以任意搭配。
//   id、name、done「某件事」后面接的那句话、grow 按住时的提示、place 读屏念的「某某上的什么」
//   tally(year, done, open) → 标题下面那句话
//   pick(items, year) → 放进画面的事，排好顺序（items.js 里有两种）
//   layout(count, items, seed) → { nodes, branches, spots }  纯函数，坐标以起点为 (0,0)、y 向上、总高约 1。
//       n 件的结果必须是 n+1 件的前缀，新的一件才能接着长。spots[i] 是第 i 件事的位置。
//   route(layout, index) → [{x, y}…]  光从起点走到第 index 件事的路
//   layers  这种形式自己的画面，画在灯的后面
//   可选：sway(point, time) → x 方向的偏移；hang 灯垂下来的绳长
//   放没做的事时还要：spare 没做的那种叫什么、ready 刚记下一件没做的事时说的话
//   镜头能拉近时还要：whole 回到全景的按钮上写什么
//   能画邻岛时还要：harbour(layout, neighbours) → 每座邻岛放在哪、桥从哪到哪
//   nearer、farther 拉到多近、多远就走进下一种（journey.js）
//   stops 自己从远到近的几个停靠点叫什么；有它就不走 journey.js 那条路，stage 要有 travel(way)、会报 onLevel
//   ask 为 false：第一次来不问要哪种样子
//   自带引擎时还要：Stage；sky 为 true 时背景是跟着天色走的天空；usable() 这台机器画不画得了
import { useSyncExternalStore } from "react";
import { choice } from "../lib/choice.js";
import city from "./city/index.js";
import island from "./island/index.js";
import planet from "./planet/index.js";
import stars from "./stars/index.js";
import tree from "./tree/index.js";
import world from "./world/index.js";

// 第一项是默认；只有主动选过才会记住。要换回旧的默认，把 world 挪到最后
export const FORMS = [world, island, city, planet, tree, stars].filter((form) => form.usable?.() ?? true);
const chosen = choice("lifelist-world", FORMS);

export const useForm = () => ({ form: chosen.use(), setForm: chosen.set, picked: useSyncExternalStore(chosen.watch, chosen.picked) });
