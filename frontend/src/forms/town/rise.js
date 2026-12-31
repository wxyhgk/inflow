import { burst, ring } from "../../stage/draw.js";
import { RISE, spring } from "./growth.js";

// 替换 bloom：楼从地里弹出来，抖两下站稳。
export const rise = {
  id: "rise",
  seconds: RISE,
  overlap: 0.3, // 光还没散，楼就冒头了
  start(stage, show) {
    show.veil = 0;
    const lamp = stage.lampAt(stage.items.length);
    ring(stage, lamp.x, lamp.y, lamp.r * 3.4, 0.55);
    burst(stage, lamp.x, lamp.y, 44, 220);
    stage.pulse(0.7);
  },
  draw(stage, g, p, dt, show) {
    show.open = spring(p * RISE);
  },
  end(stage, show) {
    show.open = 1;
  },
};
