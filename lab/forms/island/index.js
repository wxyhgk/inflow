import { scene } from "../../town/scene.js";
import { TownStage } from "../../town/stage.js";
import { Ground } from "./ground.js";
import { layout, route } from "./layout.js";
import * as things from "./things.js";
import { sun, view } from "./view.js";

// 岛屿小镇：一年是一座岛。时间让城从广场往外长。
export default {
  id: "island",
  name: "岛屿小镇",
  title: "做过的事，都住在这里",
  done: "盖在岛上了",
  layout,
  route,
  Stage: TownStage,
  view,
  place: (p, plan, lift) => [p.x, p.y, lift],
  start: () => ({ x: 0, y: 0 }), // 光落在广场
  layers: [scene({
    Ground, sun, ...things,
    world: (plan) => ({ ball: 0, center: [0, 0, 0], reach: plan.radius + 2.6, sea: 4.4 }),
  })],
};
