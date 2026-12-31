import { useEffect } from "react";

// 此刻的气氛。视图只说走到了哪一步，怎么画由主题的 Backdrop 决定。
// Backdrop 每帧向目标靠近，所以换页时是渐变的。
//   dawn 0..1  天亮了多少，也就是这段旅程走了多远
//   meet 0..1  第二团光离得多近；0 时不出现
//   calm 0..1  内容多的页面把画面压暗，让字更清楚
//   side       宽屏时太阳离中线多远，让开左侧的文字
//   bare       画面本身就是内容（小树），窄屏也不压暗
export const mood = { dawn: 0.08, meet: 0, calm: 0, energy: 0, scroll: 0, side: 0.3, bare: false };
const watchers = new Set();

export function watchMood(callback) {
  watchers.add(callback);
  return () => watchers.delete(callback);
}

function setMood(next) {
  Object.assign(mood, next);
  watchers.forEach((callback) => callback());
}

export function useMood({ dawn, meet = 0, calm = 0, side = 0.3, bare = false }) {
  useEffect(() => setMood({ dawn, meet, calm, side, bare }), [dawn, meet, calm, side, bare]);
}

// 打字、说话、得到回应时，光会跟着亮一下。
export function pulse(amount = 0.35) {
  setMood({ energy: Math.min(1, mood.energy + amount) });
}

export function setScroll(scroll) {
  setMood({ scroll });
}
