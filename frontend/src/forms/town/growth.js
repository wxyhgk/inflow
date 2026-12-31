// 楼怎么长出来：像果冻一样弹几下再站稳。只管时间，不管画。
export const RISE = 1.35; // 秒

// 0 → 1，中间会冲过头
export const spring = (t) => (t <= 0 ? 0 : t >= RISE ? 1 : 1 - Math.exp(-4.6 * t) * Math.cos(10.5 * t) * (1 - t / RISE));

// 长高时变瘦，压扁时变胖
export const squash = (tall) => [tall <= 0 ? 0 : 1 + (1 - tall) * 0.42, Math.max(0, tall)];
