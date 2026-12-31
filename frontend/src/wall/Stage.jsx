import { useEffect, useRef } from "react";
import { iconImage } from "../icons/art.js";
import { isStill, watchStill } from "../motion/index.js";
import { useTheme } from "../themes/index.jsx";
import { studio } from "./clay/studio.js";
import { shift } from "./place.js";
import { aim } from "./shows/plan.js";

const STILL_FOR = 4000; // 减少动态效果时，「拼好」停多久再换成「分开后」
const FADE = 500; // 从头再来时，上一遍的结尾淡出去多久

// 摆法变了：旧画面留一张影子，和新画面一起朝同一边滑过去，像镜头移到新的位置。
function slide(ghost, holder, layers, [dx, dy]) {
  const style = getComputedStyle(holder);
  const [long, easing] = [style.getPropertyValue("--morph-time").trim(), style.getPropertyValue("--morph-ease")];
  const time = Number.parseFloat(long) * (long.endsWith("ms") ? 1 : 1000);
  if (!time) return;
  [ghost.width, ghost.height] = [layers[0].width, layers[0].height];
  const g = ghost.getContext("2d");
  for (const layer of layers) g.drawImage(layer, 0, 0);
  ghost.hidden = false;
  const at = (k) => `translate(${dx * k * 100}%, ${dy * k * 100}%)`;
  const timing = { duration: time, easing };
  holder.animate({ transform: [at(1), at(0)] }, timing);
  ghost.animate({ transform: [at(0), at(-1)] }, timing).onfinish = () => {
    ghost.hidden = true;
  };
}

// 从头再来：上一遍的结尾留一张影子，慢慢淡掉，看不出断开
function fade(ghost, layers) {
  if (!ghost.hidden) return;
  [ghost.width, ghost.height] = [layers[0].width, layers[0].height];
  const g = ghost.getContext("2d");
  for (const layer of layers) g.drawImage(layer, 0, 0);
  ghost.hidden = false;
  ghost.style.zIndex = 1;
  ghost.animate({ opacity: [1, 0] }, { duration: FADE, easing: "ease-in-out" }).onfinish = () => {
    ghost.hidden = true;
    ghost.style.zIndex = "";
  };
}

// 两层画布：下面一层不动，只画一次；上面一层一直在画：每个人的东西一直飘着，演完又从头来。
export function Stage({ show, wall, world, seat, time, clock, own, picked, onTap, onFlick, onDrag, onLift }) {
  const under = useRef(null);
  const over = useRef(null);
  const ghost = useRef(null);
  const holder = useRef(null);
  const { theme } = useTheme();
  const images = useRef(new Map());
  const since = useRef(null);
  const wake = useRef(() => {});
  const now = useRef(null);
  now.current = { show, wall, world, seat, own, picked };

  const icons = show.together ? [...own, ...wall.devices, ...(wall.game?.sides ?? wall.game?.heroes ?? [])].map((one) => one.icon ?? one.thing).filter(Boolean) : wall.lamps;
  const wanted = [...new Set(icons)].sort().join(" ");
  useEffect(() => {
    let live = true;
    images.current = new Map();
    for (const key of wanted ? wanted.split(" ") : []) {
      iconImage(key, theme).then((image) => {
        if (!live) return;
        images.current.set(key, image);
        wake.current();
      }, () => {});
    }
    return () => (live = false);
  }, [wanted, theme]);

  useEffect(() => {
    let quiet = isStill();
    let [painted, dense, art, frame, timer, before, started] = ["", 0, null, 0, 0, null, null];

    function draw() {
      frame = 0;
      const { show, wall, world, seat, own, picked } = now.current;
      const slot = world.seats[seat];
      if (!slot || !over.current) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const [w, h] = [window.innerWidth, window.innerHeight];
      const [wide, tall] = [Math.round(w * ratio), Math.round(h * ratio)];
      const fine = ratio / slot.mm;
      if (fine !== dense || art?.images !== images.current) {
        dense = fine;
        art = { ...studio(dense, images.current), images: images.current };
      }
      const t = time();
      since.current ??= t;
      const view = { seat, device: wall.devices[seat].id, own, picked, art, quiet, w, h, ripple: wall.ripple, images: images.current, since: quiet ? 0 : since.current };
      const place = (g) => (show.together ? aim(g, slot, dense, tall) : g.setTransform(ratio, 0, 0, ratio, 0, 0));

      const key = JSON.stringify([show.id, wide, tall, ratio, seat, wall.seed, wall.devices.map((d) => [d.id, d.width, d.height, d.mm, d.lift, d.col, d.row, d.thing]), wall.game?.floor]);
      if (painted !== key) {
        const cells = wall.devices.map((d) => `${d.id}${d.col},${d.row}`).join();
        const moved = painted && before.show === show && before.cells !== cells && shift(before.devices, wall.devices, wall.devices[seat].id);
        if (moved) slide(ghost.current, holder.current, [under.current, over.current], moved);
        before = { show, cells, devices: wall.devices };
        painted = key;
        for (const canvas of [under.current, over.current]) [canvas.width, canvas.height] = [wide, tall];
        const g = under.current.getContext("2d");
        place(g);
        show.back(g, world, view);
      }

      const epoch = show.together && wall.arranging ? null : wall.epoch;
      if (!quiet && show.together && epoch && started && epoch !== started && painted === key) fade(ghost.current, [under.current, over.current]);
      started = show.together ? epoch : null;
      const top = over.current.getContext("2d");
      top.setTransform(1, 0, 0, 1, 0, 0);
      top.clearRect(0, 0, wide, tall);
      place(top);
      clearTimeout(timer);
      const later = (at) => (timer = setTimeout(ask, Math.max(0, at - t)));
      if (quiet && show.live) return void show.life(top, world, view, t, epoch);
      if (quiet) {
        const met = epoch !== null && show.together && t > epoch + STILL_FOR;
        show.life(top, world, view, epoch === null ? t + 1e8 : epoch + (met ? world.rest : show.still(world)) * 1000, epoch);
        if (epoch !== null && show.together && !met) later(epoch + STILL_FOR);
        return;
      }
      show.life(top, world, view, t, epoch);
      ask();
    }
    const ask = () => (frame ||= requestAnimationFrame(draw));
    wake.current = ask;
    const unwatch = watchStill(() => {
      quiet = isStill();
      ask();
    });
    window.addEventListener("resize", ask);
    ask();
    return () => {
      wake.current = () => {}; // 图标可能在离开以后才解码好
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      unwatch();
      window.removeEventListener("resize", ask);
    };
  }, [time]);
  useEffect(() => void wake.current(), [show, world, wall, seat, own, picked, clock]);
  useEffect(() => void (since.current = null), [show]);

  // 手指按下的地方换成世界里的毫米；横着划过去算拨一下
  const from = useRef(null);
  const spot = (e) => {
    const { x, foot = 0, mm } = world.seats[seat];
    return { x: x + e.clientX * mm, y: foot - (window.innerHeight - e.clientY) * mm };
  };
  return (
    <>
      <canvas ref={ghost} className="wall-canvas" aria-hidden="true" hidden />
      <div ref={holder} className="wall-canvas">
      <canvas ref={under} className="wall-canvas" aria-hidden="true" />
      <canvas
        ref={over}
        className="wall-canvas wall-live"
        role="img"
        aria-label={show.label}
        onPointerDown={(e) => {
          if (from.current && from.current.id !== e.pointerId) return; // 已经有一根手指了，手掌碰到的不算
          from.current = { id: e.pointerId, x: e.clientX };
          if (world.seats[seat]) onTap(spot(e));
        }}
        onPointerMove={(e) => e.pointerId === from.current?.id && onDrag?.(spot(e))}
        onPointerUp={(e) => {
          if (e.pointerId !== from.current?.id) return;
          onLift?.();
          const far = e.clientX - from.current.x;
          from.current = null;
          if (Math.abs(far) > 24) onFlick(Math.sign(far) * (Math.abs(far) > window.innerWidth * 0.4 ? 2 : 1));
        }}
        onPointerCancel={(e) => {
          if (e.pointerId !== from.current?.id) return;
          onLift?.();
          from.current = null;
        }}
      />
      </div>
    </>
  );
}
