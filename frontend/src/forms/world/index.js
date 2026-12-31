import { everything } from "../items.js";
import { canDraw } from "../town/common.js";
import { scene } from "../town/scene.js";
import { signs } from "../town/signs.js";
import { galaxy, harbour } from "./galaxy.js";
import { Ground } from "./ground.js";
import { HIGH, layout, route } from "./layout.js";
import { REALMS } from "./realms.js";
import { WorldStage } from "./stage.js";
import * as things from "./things.js";
import { hidden, STOPS, sun, view } from "./view.js";

// 我的世界：水、陆、空在同一颗星球上。往外拉是银河，一颗星球一个人；往里拉停在一件事面前。
export default {
  id: "world",
  name: "我的世界",
  done: "长在星球上了",
  grow: "松手",
  place: "世界里的事",
  tally: (year, done, open) => [done && `${done} 件做到了`, open && `${open} 件还想做`].filter(Boolean).join(" · ") || "还空着",
  spare: "空地",
  whole: "看整颗星球",
  ready: "有了一块地",
  ask: false, // 第一次来不问要哪种样子
  stops: STOPS,
  pick: everything,
  layout,
  route,
  Stage: WorldStage,
  sky: true,
  usable: canDraw,
  view,
  stand: things.place,
  start: ({ layout }) => layout.nodes[layout.branches.at(-1).path[0]],
  hidden,
  harbour,
  layers: [
    galaxy,
    scene({
      Ground, sun, ...things,
      world: (plan) => ({ ball: plan.radius, center: [0, 0, 0], reach: plan.radius + HIGH + 2.4, sea: 9 }),
    }),
    signs(({ land, lift, ...at }, stage) => {
      const { name, color } = REALMS[land];
      return stage.space > 0.12 || hidden({ ...at, lift }, stage) ? null : { name, color, at: things.place({ ...at, lift }, stage.layout, 1.5) };
    }, { few: 0, big: [98, 52], most: 7 }),
  ],
};
