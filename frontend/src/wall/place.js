import { layout } from "./world.js";

// 小排列图上每块屏画在哪儿、哪些地方可以放，都是纯函数。
export const SIDES = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
export const SAY = { left: "左边", right: "右边", up: "上面", down: "下面" };

// box 里放得下的一张图：blocks 是现在的样子；spots 是 id 这块可以去的地方，{to, side} 就是发给服务的内容。
export function picture(devices, box, id) {
  const { slots, width } = layout(devices);
  const top = Math.max(...slots.map((s) => s.lift + s.height));
  const rects = slots.map((s) => ({ id: s.id, col: s.col, row: s.row, x: s.x, y: top - s.lift - s.height, w: s.width, h: s.height }));
  const spots = id ? around(rects, rects.find((r) => r.id === id)) : [];
  const all = [...rects, ...spots];
  const [x0, y0] = [Math.min(...all.map((r) => r.x)), Math.min(...all.map((r) => r.y))];
  const [x1, y1] = [Math.max(width, ...all.map((r) => r.x + r.w)), Math.max(...all.map((r) => r.y + r.h))];
  const k = Math.min(box.w / (x1 - x0), box.h / (y1 - y0));
  const [dx, dy] = [(box.w - (x1 - x0) * k) / 2, (box.h - (y1 - y0) * k) / 2];
  const fit = ({ x, y, w, h, ...rest }) => ({ ...rest, x: dx + (x - x0) * k, y: dy + (y - y0) * k, w: w * k, h: h * k });
  return { blocks: rects.map(fit), spots: spots.map(fit) };
}

// 每块别人的屏四边各有一个位置；自己现在就在那儿的不算。空位画成自己的大小，已经有人的画成插进去的一条缝。
function around(rects, me) {
  const at = (col, row) => rects.find((r) => r.col === col && r.row === row);
  const seen = new Set();
  const found = [];
  for (const to of rects.filter((r) => r !== me)) {
    for (const [side, [right, down]] of Object.entries(SIDES)) {
      const [col, row] = [to.col + right, to.row + down];
      const there = at(col, row);
      if (there === me) continue;
      const gap = 12;
      if (there) {
        const seam = [Math.min(to.col, col), Math.min(to.row, row), right ? 1 : 0].join();
        if (seen.has(seam)) continue;
        seen.add(seam);
        const thin = 26;
        found.push(right
          ? { to: to.id, side, taken: true, x: (right > 0 ? to.x + to.w : to.x) + right * gap * 0.6 - thin / 2, y: to.y, w: thin, h: to.h }
          : { to: to.id, side, taken: true, x: to.x, y: (down > 0 ? to.y + to.h : to.y) + down * gap * 0.6 - thin / 2, w: to.w, h: thin });
        continue;
      }
      const cell = `${col},${row}`;
      if (seen.has(cell)) continue;
      seen.add(cell);
      const x = right ? (right > 0 ? to.x + to.w + gap : to.x - gap - me.w) : to.x + (to.w - me.w) / 2;
      const y = down ? (down > 0 ? to.y + to.h + gap : to.y - gap - me.h) : to.y + to.h - me.h;
      found.push({ to: to.id, side, x, y, w: me.w, h: me.h });
    }
  }
  return found;
}

// 手指松开的地方离哪个位置最近
export function landing(spots, { x, y }) {
  const far = (s) => Math.hypot(Math.max(s.x - x, 0, x - s.x - s.w), Math.max(s.y - y, 0, y - s.y - s.h)) + Math.hypot(s.x + s.w / 2 - x, s.y + s.h / 2 - y) * 0.01;
  return spots.reduce((a, b) => (a && far(a) <= far(b) ? a : b), null);
}

// 自己这块相对别人挪了多远，画面就从那边滑进来：[-1..1, -1..1]，没挪是 null
export function shift(before, after, id) {
  const offset = (devices) => {
    const { slots } = layout(devices);
    const me = slots.find((s) => s.id === id);
    const others = slots.filter((s) => s !== me);
    if (!me || !others.length) return [0, 0];
    const mean = (of) => others.reduce((sum, s) => sum + of(s), 0) / others.length;
    const [x, y] = [(s) => s.x + s.width / 2, (s) => -s.lift - s.height / 2];
    return [(x(me) - mean(x)) / me.width, (y(me) - mean(y)) / me.height];
  };
  const [a, b] = [offset(before), offset(after)];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const far = Math.hypot(dx, dy);
  return far < 0.1 ? null : [dx, dy].map((v) => v / Math.max(1, far));
}
