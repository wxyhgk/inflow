import { useEffect, useRef } from "react";
import { mood, watchMood } from "../lib/mood.js";
import { sky, watchSky } from "../lib/sky.js";
import "./weather.css";

// 字的颜色在 night 过半时整个换掉，所以画面快速越过中间那段灰，两边的字才都看得清。
export const dayness = (night) => (night < 0.45 ? 1 - night * 0.3 : night > 0.55 ? (1 - night) * 0.3 : 0.865 - (night - 0.45) * 7.3);

// 跟着钟点和天气走的天空：几层渐变叠在一起，只改透明度。配色在主题的 --sky-* 里。
export default function Weather() {
  const box = useRef(null);
  useEffect(() => {
    const [day, warm, wet, wash] = box.current.children;
    const paint = () => {
      const now = sky();
      const light = dayness(now.night);
      day.style.opacity = light;
      warm.style.opacity = now.warm * light;
      wet.style.opacity = (now.rain * 0.8 + now.snow * 0.35) * light;
      // 内容多的页面把画面盖淡，让字更清楚
      wash.style.opacity = mood.bare ? 0 : Math.max(mood.calm, mood.scroll, innerWidth < innerHeight * 1.2 ? 0.6 : 0.2);
    };
    paint();
    const unwatch = [watchSky(paint), watchMood(paint)];
    return () => unwatch.forEach((stop) => stop());
  }, []);
  return (
    <div ref={box} className="weather" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </div>
  );
}
