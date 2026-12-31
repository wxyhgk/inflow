import { useLayoutEffect } from "react";

// 每个人的按钮：颜色顺着头像的色相，按下去的样子顺着编号；形状和大小全站一样。
// 颜色在主题的 tokens.css 里（--own-1…），不用天蓝（和天空混在一起），也不用紫色（只表示「模拟」）。
export const COLORS = 6;
const PRESSES = ["scale(0.94)", "scale(1.05, 0.88)", "scale(0.93) rotate(-2deg)", "scale(0.9, 1.06)"];

export function ownLook({ id, avatar_hue: hue }) {
  const color = Math.floor((((hue % 360) + 360) % 360) / (360 / COLORS)) + 1;
  return {
    "--glow": `var(--own-${color})`,
    "--glow-hot": `color-mix(in srgb, var(--own-${color}) 75%, var(--paper))`,
    "--own-press": PRESSES[id % PRESSES.length],
  };
}

export function useOwnLook(me) {
  const id = me?.id;
  const hue = me?.avatar_hue;
  useLayoutEffect(() => {
    if (id === undefined) return undefined;
    const { style } = document.documentElement;
    const look = Object.entries(ownLook({ id, avatar_hue: hue }));
    look.forEach(([name, value]) => style.setProperty(name, value));
    return () => look.forEach(([name]) => style.removeProperty(name));
  }, [id, hue]);
}
