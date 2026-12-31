import island from "../island/index.js";
import { Ground } from "../island/ground.js";
import { LANDS } from "../island/lands.js";
import { model } from "../island/neighbours.js";
import * as things from "../island/things.js";
import { sun } from "../island/view.js";
import { tallyOf } from "../town/common.js";
import { scene } from "../town/scene.js";
import { signs } from "../town/signs.js";
import { STYLE } from "../town/style.js";
import { mark, tower } from "./towers.js";

// 现代城市：和岛屿小镇同一张平面图，换成玻璃塔楼和街区。
const { city: C } = STYLE;
const NAMES = { peak: "山野街区", shore: "滨海", bloom: "在意的人", grove: "文艺区", field: "社区", lane: "中心区" };
const parts = (color) => [16, 8, 0].map((k) => ((color >> k) & 255) / 255);
const [paved, plain] = [C.ground.map(parts), parts(C.plain)];

class Blocks extends Ground {
  tone(kind) {
    return paved[kind] ?? plain;
  }
}

export default {
  ...island,
  id: "city",
  name: "现代城市",
  done: "在城里亮起来了",
  grow: "松手",
  place: "城里的事",
  tally: tallyOf,
  whole: "看整座城",
  nearer: 0, // 再近就是一件一件的事
  farther: 0.8,
  layers: [
    scene({
      Ground: Blocks, sun, ...things, neighbours: model,
      build: tower,
      extras: (plan, piece) => things.dress(plan, piece, (spot) => (spot.land >= 0 ? mark : null)),
      world: (plan) => ({ ball: 0, center: [0, 0, 0], reach: plan.radius + 3.4, sea: 4.4 }),
    }),
    signs(({ land }) => ({ name: NAMES[LANDS[land].id], color: C.ground[land] })),
  ],
};
