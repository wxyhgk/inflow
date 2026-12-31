import { glow, smooth, span } from "../draw.js";

const SECONDS = 1.65;
const ARRIVE = 1.35;

// 光从起点沿着路走到新的位置，身后的线跟着长出来。
export const climb = {
  id: "climb",
  seconds: SECONDS,
  start(stage, show) {
    show.veil = 0;
    show.route = stage.form.route(stage.layout, stage.items.length);
  },
  draw(stage, g, p, dt, show) {
    const t = p * SECONDS;
    show.grow = smooth(span(t, 0.35, ARRIVE));
    const head = smooth(span(t, 0, ARRIVE)) * (show.route.length - 1);
    const tail = Math.max(0, head - 16);
    const fade = 1 - span(t, ARRIVE, SECONDS);
    for (let i = Math.floor(tail); i <= head; i++) {
      const spot = stage.at(show.route[i]);
      const near = span(i, tail - 1, head) * fade;
      glow(stage, g, spot.x, spot.y, 7 + near * 22, near * 0.75);
    }
  },
  end(stage, show) {
    show.grow = 1;
  },
};
