import { burst, outBack, ring } from "../draw.js";

// 灯打开。
export const bloom = {
  id: "bloom",
  seconds: 0.9,
  overlap: 0.3, // 光还没散，灯就亮了
  start(stage, show) {
    show.veil = 0;
    const lamp = stage.lampAt(stage.items.length);
    ring(stage, lamp.x, lamp.y, stage.size * 0.3);
    burst(stage, lamp.x, lamp.y, 60, 260);
    stage.pulse(0.6);
  },
  draw(stage, g, p, dt, show) {
    show.open = outBack(p);
  },
};
