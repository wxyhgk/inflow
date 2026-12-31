import * as heart from "./heart.js";
import * as ring from "./ring.js";
import * as table from "./table.js";
import * as train from "./train.js";
import * as walk from "./walk.js";

// 一起玩什么。加一种玩法：在这里写一个文件，登记一行，后端 walls.SHOWS 里也加上名字。
//   world(wall)   → 地图：{seats, rest 开始后多少秒全部停下, …}，只在有人进出、点了、拨了的时候算一次
//   back(g, p, view)             不动的底，只画一次
//   life(g, p, view, t, epoch)   会动的部分；还没开始时 epoch 是 null。同一个 t 每块屏算出来的一样
//   still(p)      减少动态效果时，停在开始后第几秒的画面
//   idle(p, u)    可以没有：第 u 秒正停着没动，到第几秒再接着动
//   kept(p, i)    分开以后第 i 块屏留下什么：[{kind, icon?, tint}]
// 除了长画面，都按毫米画，见 plan.js；都要每人先点一座自己的楼。
export const SHOWS = [
  { id: "walk", name: "长画面", label: "几块屏拼成的风景，一个提灯的小人正从左边走到右边", ...walk },
  { id: "heart", name: "一颗心", label: "几座小岛合成一颗心，小人走到对方的屏幕里", together: true, ...heart },
  { id: "train", name: "火车", label: "小火车钻过几块屏，把每个人的一座楼送到别人家", together: true, ...train },
  { id: "table", name: "圆桌", label: "几块屏拼成一张圆桌，菜从一块屏转到下一块屏", together: true, ...table },
  { id: "ring", name: "一个圈", label: "大家和自己的楼手拉手围成一个圈，从一块屏转到下一块屏", together: true, ...ring },
];
export const showOf = (id) => SHOWS.find((show) => show.id === id) ?? SHOWS[0];
