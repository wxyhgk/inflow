import { GAP } from "../world.js";

// 横跨所有屏的格子，五子棋和闯关共用：格子只有编号 (c, r)，隔着边框也接着数。c 从左往右，r 从下往上。
export const CELL = 8.8; // 一格多少毫米：手指点得准
const [ABOVE, BELOW] = [108, 58]; // 上面和下面让出多少像素给按钮

// 几段区间并起来，每一段里均匀排线。from 是从小的那头排还是从大的那头排
function lines(spans, up) {
  const merged = [];
  for (const [a, b] of [...spans].sort((one, two) => one[0] - two[0])) {
    if (merged.length && a <= merged.at(-1)[1]) merged.at(-1)[1] = Math.max(merged.at(-1)[1], b);
    else merged.push([a, b]);
  }
  const found = merged.flatMap(([a, b]) => {
    const n = Math.max(1, Math.floor((b - a) / CELL));
    const edge = up ? CELL / 2 : (b - a - (n - 1) * CELL) / 2;
    return Array.from({ length: n }, (_, i) => (up ? b - edge - (n - 1 - i) * CELL : a + edge + i * CELL));
  });
  // 从下往上数：手机浏览器的地址栏收起来时，只在上面多出几行，下过的子不动
  return up ? found.reverse() : found;
}

export function grid({ seats }, { devices }, below = BELOW) {
  for (const [i, s] of seats.entries()) {
    const { mm } = devices[i];
    const [high, low] = [s.top + ABOVE * mm, s.foot - below * mm];
    s.play = high < low - CELL ? [high, low] : [s.top, s.foot];
  }
  const xs = lines(seats.map((s) => [s.x, s.x + s.width]), false);
  const ys = lines(seats.map((s) => s.play), true);
  const cells = new Map();
  xs.forEach((x, c) => ys.forEach((y, r) => {
    const s = seats.find((q) => x > q.x + CELL * 0.3 && x < q.x + q.width - CELL * 0.3 && y > q.play[0] && y < q.play[1]);
    if (s) cells.set(`${c} ${r}`, { c, r, x, y, seat: s.i });
  }));
  // 每块屏的那一片，有邻居的那边伸到边框正中，连成一整块
  const board = seats.map((s) => {
    const mine = [...cells.values()].filter((q) => q.seat === s.i);
    const { left, right, up, down } = s.beside;
    if (!mine.length) return null;
    const [x0, x1, y0, y1] = [
      left ? s.x - GAP / 2 - 1 : Math.min(...mine.map((q) => q.x)) - CELL * 0.62, right ? s.x + s.width + GAP / 2 + 1 : Math.max(...mine.map((q) => q.x)) + CELL * 0.62,
      up ? s.top - GAP / 2 - 1 : Math.min(...mine.map((q) => q.y)) - CELL * 0.75, down ? s.foot + GAP / 2 + 1 : Math.max(...mine.map((q) => q.y)) + CELL * 0.75,
    ];
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  }).filter(Boolean);
  return { cells, board, xs, ys };
}
