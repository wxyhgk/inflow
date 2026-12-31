import { mix, picture as paint, ring, smooth, span } from "../draw.js";

const SECONDS = 1.75;

// 画面显影，停一会儿。
export const picture = {
  id: "picture",
  seconds: SECONDS,
  overlap: 0.6, // 光点还没散尽就开始显影
  start(stage, show) {
    show.rung = false;
  },
  draw(stage, g, p, dt, show) {
    const t = p * SECONDS;
    const seen = smooth(span(t, 0, 0.45));
    show.seen = seen; // 下一幕接着这个亮度往下演
    paint(stage, g, show, mix(1.06, 1, seen), seen);
    if (t < 0.2 || show.rung) return;
    show.rung = true;
    ring(stage, stage.focus.x, stage.focus.y, stage.picture * 1.25);
    stage.pulse(0.7);
  },
};
