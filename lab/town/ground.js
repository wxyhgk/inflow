// 地：一团团圆融成的岛。每个顶点记着离岸多远（正数在岸里），高低、沙滩、浪花都从它来。
const HARD = 2.6; // 越大，两团之间的坳越深

export const field = (sum) => Math.log(sum + 1e-9) / HARD;
export const share = (inside) => Math.exp(HARD * Math.max(-3.2, inside)) - Math.exp(HARD * -3.2);

// 离岸的距离 → 高度：岸里是平的，圆圆地落进水里
export function height(f) {
  const t = Math.min(1, Math.max(0, (0.34 - f) / 0.62));
  return -0.42 * t * t * (3 - 2 * t) - 0.5 * Math.max(0, Math.min(1, (-0.28 - f) / 1.2));
}
export const WATER = -0.2;
