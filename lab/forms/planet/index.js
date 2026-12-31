import { scene } from "../../town/scene.js";
import { TownStage } from "../../town/stage.js";
import { Ground } from "./ground.js";
import { layout, route } from "./layout.js";
import * as things from "./things.js";
import { sun, view } from "./view.js";

// 小星球：一年是一颗会长大的星球，人生的每一面是一块大陆。转着看。
export default {
  id: "planet",
  name: "小星球",
  title: "做过的事，是一颗星球",
  done: "落在星球上了",
  layout,
  route,
  Stage: TownStage,
  view,
  place: things.place,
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
