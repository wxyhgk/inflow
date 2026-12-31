import { everything } from "../items.js";
import { canDraw, tallyOf } from "../town/common.js";
import { scene } from "../town/scene.js";
import { TownStage } from "../town/stage.js";
import { Ground } from "./ground.js";
import { layout, route } from "./layout.js";
import * as things from "./things.js";
import { sun, view } from "./view.js";

// 小星球：一个人一颗会长大的星球，人生的每一面是一块大陆。转着看。
export default {
  id: "planet",
  name: "小星球",
  done: "落在星球上了",
  grow: "松手",
  place: "星球上的事",
  tally: tallyOf,
  spare: "空地",
  whole: "看整颗星球",
  ready: "有了一块地",
  pick: everything,
  layout,
  route,
  Stage: TownStage,
  sky: true,
  usable: canDraw,
  view,
  nearer: 0.62,
  stand: things.place,
  start: ({ layout }) => layout.nodes[layout.branches.at(-1).path[0]], // 光落在最近的亲邻家
  hidden({ up }, { camera, layout }) {
    const { eye } = camera.view;
    return up[0] * eye[0] + up[1] * eye[1] + up[2] * eye[2] < layout.radius * 1.02;
  },
  layers: [scene({
    Ground, sun, ...things,
    world: (plan) => ({ ball: plan.radius, center: [0, 0, 0], reach: plan.radius + 1.9, sea: 9 }),
  })],
};
