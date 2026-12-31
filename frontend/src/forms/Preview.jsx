import { useEffect, useRef } from "react";
import { iconImage } from "../icons/art.js";
import { skyNow } from "../lib/sky.js";
import { isStill } from "../motion/index.js";
import { Stage } from "../stage/stage.js";
import { useTheme } from "../themes/index.jsx";

// 预览只看不拖
const HANDS_OFF = { addEventListener() {}, removeEventListener() {} };
const nothing = () => {};
const FRAME = 40;

// 把某种样子画成一小张。hour 不给就跟着现在的天色；spin 每秒转多少弧度，不给就是静止的一张。
export function Preview({ form, items, seed, hour, spin = 0, className }) {
  const canvas = useRef(null);
  const { theme } = useTheme();
  useEffect(() => {
    if (!canvas.current.clientWidth) return; // 窄屏上藏起来的，不画
    const stage = new (form.Stage ?? Stage)(canvas.current, {
      look: theme.tree, form, seed, still: true, surface: HANDS_OFF,
      loadImage: (key) => iconImage(key, theme), pulse: nothing, onDone: nothing, ...skyNow(theme.hour), ...(hour !== undefined && { hour }),
    });
    stage.resting = true; // 说话的那团光不画
    stage.plain = true; // 小图边上会裁掉云，不画
    stage.away = 1;
    stage.setItems(items);
    const timer = spin && stage.camera && !isStill() && setInterval(() => {
      stage.camera.goal.yaw += (spin * FRAME) / 1000;
      stage.wake();
    }, FRAME);
    return () => {
      clearInterval(timer);
      stage.destroy();
    };
  }, [form, theme]);
  return <canvas ref={canvas} className={className} aria-hidden="true" />;
}
