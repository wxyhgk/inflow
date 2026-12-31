import { everything } from "../items.js";
import { canDraw, tallyOf } from "../town/common.js";
import { scene } from "../town/scene.js";
import { TownStage } from "../town/stage.js";
import { signs } from "../town/signs.js";
import { Ground } from "./ground.js";
import { grassOf, LANDS } from "./lands.js";
import { layout, route } from "./layout.js";
import { harbour, model } from "./neighbours.js";
import * as things from "./things.js";
import { sun, view } from "./view.js";

// 岛屿小镇：一个人一座岛。时间让城从广场往外长。
export default {
  id: "island",
  name: "岛屿小镇",
  done: "盖在岛上了",
  grow: "松手",
  place: "岛上的事",
  tally: tallyOf,
  spare: "空地",
  whole: "看整座岛",
  ready: "有了一块地",
  pick: everything,
  layout,
  route,
  Stage: TownStage,
  sky: true,
  usable: canDraw,
  view,
  nearer: 0.6,
  stand: (p, plan, lift) => [p.x, p.y, lift],
  start: () => ({ x: 0, y: 0 }), // 光落在广场
  harbour,
  layers: [scene({
    Ground, sun, ...things, neighbours: model,
    world: (plan) => ({ ball: 0, center: [0, 0, 0], reach: plan.radius + 2.6, sea: 4.4 }),
  }), signs(({ land }) => ({ name: LANDS[land].name, color: grassOf(land) }))],
};
