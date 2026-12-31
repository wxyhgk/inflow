import { useEffect, useRef } from "react";
import { isStill } from "../motion/index.js";
import { useTheme } from "../themes/index.jsx";
import { drawOrb, springy } from "./orb.js";

const SIZE = 480; // 画布的像素，显示大小由样式定

// moving 时才动，否则只画一张。sound.current 有 mine()、theirs() 时跟着声音鼓动；speaking 说明是谁在说
export function Orb({ sound, speaking, moving = false }) {
  const canvas = useRef(null);
  const { theme } = useTheme();
  const says = useRef(speaking);
  says.current = speaking;

  useEffect(() => {
    const ctx = canvas.current.getContext("2d");
    const still = !moving || isStill();
    const rim = getComputedStyle(canvas.current).getPropertyValue("--paper").trim();
    const level = springy(theme.motion.grow);
    const lean = springy(theme.motion.grow);
    let before = performance.now();
    let turn = 0;
    let frame;
    const draw = (now) => {
      const passed = Math.max(0, now - before) / 1000;
      before = now;
      const heard = sound?.current ? sound.current[says.current ? "theirs" : "mine"]() : 0;
      turn += passed / theme.motion.loop.time / 4;
      level.to(heard, passed);
      lean.to(says.current ? 1 : 0, passed);
      drawOrb(ctx, SIZE, { turn, level: Math.max(0, level.value), lean: lean.value, colors: theme.swatch, rim });
      if (!still) frame = requestAnimationFrame(draw);
    };
    draw(before);
    return () => cancelAnimationFrame(frame);
  }, [theme, moving]);

  return <canvas ref={canvas} className="live-orb" width={SIZE} height={SIZE} aria-hidden="true" />;
}
