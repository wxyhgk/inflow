import { curve } from "../../motion/index.js";
import { THEMES } from "../../themes/index.jsx";

// 每块屏自己选的主题可能不一样，动得不一样接缝就断了，所以都用默认主题的那几条弹簧。
const { grow, morph, press } = THEMES[0].motion;
const [swing, settle, follow] = [grow, morph, press].map(curve);

export const spring = swing; // 冲过头再弹回来
export const swell = (t) => swing(t * 0.7); // 同一条，慢一些，给大块陆地用
export const snap = settle; // 只冲过一点
// 在 long 秒里从 0 走到 1：起步轻，中间快，慢慢收住
export const glide = (t, long) => (t >= long ? 1 : follow((t / long) * follow.last));
export const SETTLED = Math.max(swing.last / 0.7, settle.last);
