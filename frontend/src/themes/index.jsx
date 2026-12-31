import { useLayoutEffect, useSyncExternalStore } from "react";
import { choice } from "../lib/choice.js";
import { setSky, skyNow, toneOf, useNight } from "../lib/sky.js";
import { isStill, motionVars, watchStill } from "../motion/index.js";
import dopamine from "./dopamine/index.js";
import dusk from "./dusk/index.js";
import sunny from "./sunny/index.js";

// 一个主题一个文件夹：
//   tokens.css  颜色、圆角、字体（CSS 变量，每个主题的变量名必须一样）
//   motion.js   界面动效的参数
//   icons.js    (图标 key) → 外框和换色
//   tree.js     画布的颜色、层和时间线
//   index.js    { id, name, swatch, hour?, Backdrop, icons, tree, motion }
//               hour 是定死的钟点，深色的主题写 21；不写就跟着真的钟点走，tokens.css 里要有白天和夜里两套
export const THEMES = [sunny, dopamine, dusk];
const chosen = choice("lifelist-theme", THEMES);

const SKY_EVERY = 5 * 60_000;

export const useTheme = () => ({ theme: chosen.use(), setTheme: chosen.set });

// 把当前主题写到根元素上：data-theme 选中 tokens.css，data-sky 说现在是白天还是夜里，动效参数写成变量。
export function ThemeProvider({ children }) {
  const { theme } = useTheme();
  const still = useSyncExternalStore(watchStill, isStill);

  const night = useNight();

  useLayoutEffect(() => {
    const follow = () => setSky(toneOf(skyNow(theme.hour)));
    follow();
    const timer = setInterval(follow, SKY_EVERY);
    return () => clearInterval(timer);
  }, [theme]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme.id;
    root.dataset.sky = night ? "night" : "day";
    motionVars(theme.motion, still).forEach(([name, value]) => root.style.setProperty(name, value));
    const base = getComputedStyle(root).getPropertyValue("--night").trim();
    document.querySelector('meta[name="theme-color"]').content = base;
  }, [theme, still, night]);

  return children;
}
