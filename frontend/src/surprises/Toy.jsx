import { useEffect, useRef } from "react";
import { iconImage } from "../icons/art.js";
import { isStill } from "../motion/index.js";
import { useTheme } from "../themes/index.jsx";
import { drawBox, drawToy, growth, OPENING, paletteOf, planOf } from "./art/index.js";

const REACH = 124; // 画布从中心到边有多少格
const LINGER = 14; // 动这么多秒，然后慢慢停下；指着它又会动

// 一份惊喜的画面：没拆时是盒子；拆开的那一刻演一遍，之后是小物自己动。
// 减少动态效果时没有过程，直接是结果。
export function Toy({ id, inside, playing, onOpened }) {
  const { theme } = useTheme();
  const canvas = useRef(null);
  const wake = useRef(() => {});
  const done = useRef(onOpened);
  done.current = onOpened;

  useEffect(() => {
    const g = canvas.current.getContext("2d");
    const still = isStill();
    const palette = paletteOf(theme);
    const box = planOf(null, id * 7919, palette);
    const toy = inside && planOf(inside.form, inside.seed, palette);
    const icons = [];
    let frame = 0;
    let last = 0;
    let time = 0;
    let until = inside ? LINGER : 0;
    let since = playing && !still ? 0 : null;
    let shake = 0;
    if (playing && still) done.current?.();

    function draw() {
      const { clientWidth: size } = canvas.current;
      const dpr = Math.min(devicePixelRatio, 2);
      const full = Math.round(size * dpr);
      if (canvas.current.width !== full) canvas.current.width = canvas.current.height = full;
      const unit = full / (REACH * 2);
      g.setTransform(unit, 0, 0, unit, full / 2, full / 2);
      g.clearRect(-REACH, -REACH, REACH * 2, REACH * 2);
      if (!toy || since !== null) drawBox(g, box, { t: time, shake, since });
      if (!toy) return;
      const grown = since === null ? 1 : growth(since);
      if (grown <= 0) return;
      g.save();
      g.translate(0, 60 * (1 - grown));
      g.scale(grown, grown);
      drawToy(g, inside.form, toy, time, icons);
      g.restore();
    }

    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      time += dt * Math.min(1, Math.max(0, (until - time) / 1.5) + 0.02);
      shake *= Math.exp(-dt * 3);
      if (since !== null && (since += dt) >= OPENING) {
        since = null;
        done.current?.();
      }
      draw();
      frame = since !== null || shake > 0.02 || time < until - 0.05 ? requestAnimationFrame(loop) : 0;
    }
    const run = () => {
      if (still) return draw();
      if (frame) return undefined;
      last = performance.now();
      frame = requestAnimationFrame(loop);
      return undefined;
    };
    wake.current = () => {
      if (toy) until = time + LINGER;
      else {
        shake = 1;
        until = time + 1.6;
      }
      run();
    };

    inside?.made_of.forEach(({ icon }, i) =>
      iconImage(icon, theme).then((image) => {
        icons[i] = image;
        if (!frame) draw();
      }),
    );
    draw();
    if (toy) run();
    const watch = new ResizeObserver(() => frame || draw());
    watch.observe(canvas.current);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, [theme, id, inside?.form, inside?.seed]);

  return (
    <canvas ref={canvas} className="surprises-toy" aria-hidden="true" onPointerEnter={() => wake.current()} onPointerDown={() => wake.current()} />
  );
}
