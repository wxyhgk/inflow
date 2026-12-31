import { animate, spring } from "motion";

// 界面动效的唯一来源：参数由主题的 motion.js 给，这里换成 CSS 变量和动画；减少动态效果也只在这里处理。
// 每一项写成弹簧 {stiffness, damping}，或固定的 {time 秒, ease: [四个贝塞尔数]}。
//   press 跟手   morph 变形   grow 生长   reveal 出现   loop 循环一圈
const QUIET = "(prefers-reduced-motion: reduce)";

export const isStill = () => globalThis.matchMedia?.(QUIET).matches ?? false;

export function watchStill(callback) {
  const query = window.matchMedia(QUIET);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

const css = ({ time, ease, ...params }) =>
  // 弹簧算出来是「时长 linear(…)」
  params.stiffness
    ? spring({ keyframes: [0, 1], ...params }).toString().split(/ (.*)/, 2)
    : [`${time}s`, ease ? `cubic-bezier(${ease})` : "linear"];

export function motionVars(motion, still = isStill()) {
  return Object.entries(motion).flatMap(([name, entry]) => {
    const [time, ease] = css(entry);
    return [
      [`--${name}-time`, still ? "0s" : time],
      [`--${name}-ease`, ease],
    ];
  });
}

const transition = ({ time, ease, ...params }) =>
  params.stiffness ? { type: "spring", ...params } : { duration: time, ease };

// 画布上用的曲线：给秒数，返回走到哪儿（0 起步，弹簧会冲过 1 再回来）；last 是停稳要多少秒
export function curve(entry) {
  const { time, ease, ...params } = entry;
  if (!params.stiffness) return Object.assign((t) => Math.min(1, Math.max(0, t / time)), { last: time });
  const all = spring({ keyframes: [0, 1], ...params });
  let last = 0;
  while (last < 3 && !all.next(last * 1000).done) last += 0.05;
  return Object.assign((t) => (t <= 0 ? 0 : t >= last ? 1 : all.next(t * 1000).value), { last });
}

// 从一个圆里展开成整个画面；reverse 时收回那个圆。spot: {x, y, r}
export async function morph(element, spot, entry, reverse = false) {
  if (isStill()) return;
  const far = Math.hypot(Math.max(spot.x, innerWidth - spot.x), Math.max(spot.y, innerHeight - spot.y));
  const circle = (r) => `circle(${r}px at ${spot.x}px ${spot.y}px)`;
  const [from, to] = reverse ? [far, spot.r] : [spot.r, far];
  element.style.clipPath = circle(from);
  await animate(element, { clipPath: [circle(from), circle(to)] }, transition(entry));
  if (!reverse) element.style.clipPath = "";
}

// 让一个元素弹到 target（x、y、rotate、scale……）。半路又叫它去别处时，接着当时的速度走。没给 entry 就直接摆好。
export const glide = (element, target, entry) =>
  animate(element, target, entry && !isStill() ? transition(entry) : { duration: 0 });
