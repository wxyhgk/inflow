import { clamp, lerp, TINTS } from "../clay/colors.js";
import { hop, path, pop, ring } from "../clay/land.js";
import { drift, gait, tasteOf } from "../clay/taste.js";
import { chance, GAP, layout } from "../world.js";
import { spring } from "./feel.js";

// 一起玩的几种共用的地图。单位毫米，x 从最左边算起；y 往下为正，0 是第一块屏那一行的中线。
// 每块屏：up、down 是上下边离它那一行中线 mid 多远；cx、cy 是屏的正中。
// flat：只有一排。p.cx、p.cy 是大家围着的那一点：一排时在正中，别的摆法在几块屏的缝交汇的地方。
export function plan({ devices, seed }) {
  const { slots, width } = layout(devices);
  const rows = {};
  for (const { row } of slots) {
    const here = slots.filter((s) => s.row === row);
    const low = Math.max(...here.map((s) => s.lift));
    const band = Math.max(60, Math.min(...here.map((s) => s.lift + s.height)) - low);
    rows[row] ??= { band, line: low + band * 0.42 };
  }
  const line = rows[slots[0].row].line;
  const wide = slots.reduce((sum, s) => sum + s.width, 0) + GAP * (slots.length - 1);
  const size = clamp(Math.sqrt(wide / slots.length / 66), 1, 1.4); // 屏大，东西跟着大一点，每块屏上还是一样大
  const seats = slots.map((s, i) => {
    const { tint, thing, called } = devices[i];
    const own = Math.min(size, s.width / 58); // 只待在自己屏里的东西，窄屏上小一点，免得被切掉
    const [mid, top, foot] = [line - rows[s.row].line, line - s.lift - s.height, line - s.lift];
    return { ...s, i, size: own, cx: s.x + s.width / 2, cy: (top + foot) / 2, top, foot, mid, up: top - mid, down: foot - mid, tint, thing, called, taste: tasteOf(thing, tint) };
  });
  for (const s of seats) {
    const at = (col, row) => seats.find((q) => q.col === s.col + col && q.row === s.row + row);
    s.beside = { left: at(-1, 0), right: at(1, 0), up: at(0, -1), down: at(0, 1) };
  }
  const flat = seats.every((s) => s.row === seats[0].row);
  const p = {
    seats, width, size, line, seed, flat,
    band: Math.min(...Object.values(rows).map((r) => r.band)),
    high: Math.min(...seats.map((s) => s.top)),
    deep: Math.max(...seats.map((s) => s.foot)),
  };
  return Object.assign(p, flat ? { cx: width / 2, cy: 0, hub: [] } : hub(p));
}

// 不是一排时大家围着哪一点：有拐角就在拐角的缝上；一整列就在正中，单数时是中间那块屏的正中。hub 是挨着它的几块
function hub({ seats, width, high, deep }) {
  const corners = seats.flatMap((s) => {
    const { left, right, up, down } = s.beside;
    return [[left, up], [right, up], [left, down], [right, down]].filter(([a, b]) => a && b).map(([a, b]) => {
      const x = a === left ? s.x - GAP / 2 : s.x + s.width + GAP / 2;
      const y = b === up ? s.top - GAP / 2 : s.foot + GAP / 2;
      const across = seats.find((q) => q.col === a.col && q.row === b.row);
      return { cx: x, cy: y, hub: [s, a, b, ...(across ? [across] : [])] };
    });
  });
  const far = ({ cx, cy, hub: near }) => Math.hypot(cx - width / 2, cy - (high + deep) / 2) - near.length * 20;
  if (corners.length) return corners.reduce((a, b) => (far(b) < far(a) - 1e-6 ? b : a));
  const n = seats.length;
  if (n % 2) return { cx: seats[(n - 1) / 2].cx, cy: seats[(n - 1) / 2].cy, hub: [seats[(n - 1) / 2]] };
  const [a, b] = [seats[n / 2 - 1], seats[n / 2]];
  return { cx: a.cx, cy: (a.foot + b.top) / 2, hub: [a, b] };
}

// 围着正中排一圈：[{seat, a}]，按 a 从小到大。x = sin(a)·rx，y = cos(a)·ry，a 是 0 就在最下面、离人最近。
export function around(p, rx = p.width / 2) {
  if (p.flat) return p.seats.map((seat) => ({ seat, a: Math.asin(clamp((seat.cx - p.cx) / rx, -0.97, 0.97)) }));
  const ring = [];
  const inside = [];
  for (const seat of p.seats) {
    const [x, y] = [seat.cx - p.cx, seat.cy - p.cy];
    if (Math.hypot(x, y) < 12) inside.push(seat);
    else ring.push({ seat, a: Math.atan2(x, y) });
  }
  ring.sort((a, b) => a.a - b.a);
  // 正中那块屏没有方向，坐到最空的地方去
  for (const seat of inside) {
    const gaps = ring.map(({ a }, i) => [(i + 1 < ring.length ? ring[i + 1].a : ring[0].a + Math.PI * 2) - a, a, i]);
    const [gap, a, i] = gaps.reduce((one, two) => (two[0] > one[0] + 1e-6 ? two : one));
    ring.splice(i + 1, 0, { seat, a: a + gap / 2 });
  }
  // 同一个方向上的几块隔开一点
  const least = Math.min(0.35, (Math.PI * 2) / ring.length);
  for (let i = 1; i < ring.length; i++) ring[i].a = Math.max(ring[i].a, ring[i - 1].a + least);
  const over = ring.at(-1).a - (ring[0].a + Math.PI * 2 - least);
  if (over > 0) ring.forEach((one, i) => (one.a -= (over * i) / (ring.length - 1)));
  return ring;
}

// 一笔走过每块屏正中的线，转弯的地方是圆的。at(s) → 走了 s 毫米到哪儿、朝哪边；一排时 s 就是 x。
export function track(p) {
  const { seats, size } = p;
  const way = (a, b) => (b.row === a.row ? [Math.sign(b.col - a.col), 0] : b.col === a.col ? [0, Math.sign(b.row - a.row)] : [Math.sign(b.cx - a.cx), 0]);
  const reach = (s, [dx, dy]) => [s.cx + (dx * s.width) / 2, dy < 0 ? s.top : dy > 0 ? s.foot : s.mid];
  const n = seats.length;
  const first = n > 1 ? way(seats[0], seats[1]) : [1, 0];
  const last = n > 1 ? way(seats[n - 2], seats[n - 1]) : [1, 0];
  const points = [reach(seats[0], first.map((v) => -v)), ...seats.map((s) => [s.cx, s.mid]), reach(seats[n - 1], last)];
  const dots = [points[0]];
  const line = ([ax, ay], [bx, by]) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)));
    for (let i = 1; i <= steps; i++) dots.push([lerp(ax, bx, i / steps), lerp(ay, by, i / steps)]);
  };
  const middles = [];
  for (let i = 1; i <= n; i++) {
    const [before, here, after] = [points[i - 1], points[i], points[i + 1]];
    const [a, b] = [Math.hypot(here[0] - before[0], here[1] - before[1]), Math.hypot(after[0] - here[0], after[1] - here[1])];
    const straight = Math.abs((here[0] - before[0]) * (after[1] - here[1]) - (here[1] - before[1]) * (after[0] - here[0])) < 1e-6 * a * b;
    const r = straight ? 0 : Math.min(16 * size, a * 0.45, b * 0.45);
    const from = [lerp(here[0], before[0], r / a), lerp(here[1], before[1], r / a)];
    const to = [lerp(here[0], after[0], r / b), lerp(here[1], after[1], r / b)];
    line(dots.at(-1), from);
    if (!r) middles.push(dots.length - 1);
    for (let k = 1; r && k <= 16; k++) {
      const f = k / 16;
      dots.push([(1 - f) ** 2 * from[0] + 2 * f * (1 - f) * here[0] + f * f * to[0], (1 - f) ** 2 * from[1] + 2 * f * (1 - f) * here[1] + f * f * to[1]]);
      if (k === 8) middles.push(dots.length - 1);
    }
  }
  line(dots.at(-1), points.at(-1));
  const far = [0];
  for (let i = 1; i < dots.length; i++) far.push(far[i - 1] + Math.hypot(dots[i][0] - dots[i - 1][0], dots[i][1] - dots[i - 1][1]));
  const long = far.at(-1);
  const at = (s) => {
    let [a, b] = [0, dots.length - 1];
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (far[m] <= s) a = m;
      else b = m;
    }
    const step = far[b] - far[a];
    const [dx, dy] = [(dots[b][0] - dots[a][0]) / step, (dots[b][1] - dots[a][1]) / step];
    return { x: dots[a][0] + dx * (s - far[a]), y: dots[a][1] + dy * (s - far[a]), dx, dy };
  };
  const within = (q, [x, y]) => x >= q.x && x <= q.x + q.width && y >= q.top && y <= q.foot;
  const stops = middles.map((k) => far[k]);
  // 两块屏之间的缝在第几毫米
  const seams = seats.slice(1).map((q, i) => {
    const [from, to] = [middles[i], middles[i + 1]];
    let [out, into] = [from, to];
    while (out < to && within(seats[i], dots[out + 1])) out++;
    while (into > from && within(q, dots[into - 1])) into--;
    return (far[out] + far[into]) / 2;
  });
  return { at, long, stops, edges: [-GAP / 2, ...seams, long + GAP / 2] };
}

// 把画笔挪到这块屏在世界里的位置，之后都按毫米画。dense 是一毫米几个像素点
export function aim(g, seat, dense, tall) {
  g.setTransform(dense, 0, 0, dense, -seat.x * dense, tall - seat.foot * dense);
}

// 横贯一行屏的陆地：屏中间鼓起来，两块屏之间收窄成一座桥。上下相邻的屏之间也有一座。
export function strip({ seats, size, seed }) {
  const outline = [];
  for (const start of seats.filter((s) => !s.beside.left)) {
    const run = [];
    for (let s = start; s; s = s.beside.right) run.push(s);
    const reach = (x) => {
      const seat = run.find((s) => x <= s.x + s.width + GAP / 2) ?? run.at(-1);
      const u = clamp((x - seat.x + GAP / 2) / (seat.width + GAP));
      const bulge = Math.sin(Math.PI * u) ** (seat.width > 120 ? 0.42 : 0.6);
      const wave = Math.sin(x / 23 + chance(seed, 3) * 6) * 2.4 + Math.sin(x / 11 + chance(seed, 4) * 6) * 1.1;
      return [lerp(-17 * size, seat.up * 0.7, bulge) + wave * bulge, lerp(13 * size, seat.down * 0.74, bulge) + wave * bulge * 0.7].map((y) => y + seat.mid);
    };
    const xs = [];
    for (let x = start.x - 70; x <= run.at(-1).x + run.at(-1).width + 70; x += 3) xs.push(x);
    outline.push([...xs.map((x) => [x, reach(x)[0]]), ...xs.reverse().map((x) => [x, reach(x)[1]])]);
  }
  for (const s of seats) {
    const { down } = s.beside;
    if (!down) continue;
    const [a, b] = [s.mid, down.mid];
    const ys = Array.from({ length: 25 }, (_, i) => lerp(a, b, i / 24));
    const edge = (side) => (y) => [lerp(s.cx, down.cx, (y - a) / (b - a)) + side * (13 * size + Math.sin(y / 9 + side) * 1.2), y];
    outline.push([...ys.map(edge(1)), ...ys.reverse().map(edge(-1))]);
  }
  return { shape: path(...outline) };
}

export const meadows = ({ seats, seed }) =>
  seats.flatMap((s) => {
    const whole = [s.cx, s.mid, Math.max(s.width, s.foot - s.top) * 0.8, s.taste.ground[0]]; // 整块先是他的颜色
    return [whole, whole, ...[0, 1, 2, 3].map((n) => [
      s.x + s.width * (0.14 + 0.24 * n + 0.1 * chance(seed, s.tint * 9 + n)),
      s.mid + (n % 2 ? s.down * 0.4 : s.up * 0.42),
      Math.min(70, s.width * 0.5),
      s.taste.ground[(n + 1) % 2],
    ])];
  });

// 屏幕后半边能放东西的地方，近的、靠中间的在前。from 是离中线多远才开始放；below 是放在中线下面
export function plots(p, seat, from, below) {
  const { size } = seat;
  const [wide, deep] = [16.5 * size, 13.5 * size];
  const usable = seat.width - 22 * size;
  const cols = Math.max(1, Math.floor(usable / wide) + 1);
  const rows = Math.max(1, Math.floor(((below ? seat.down * 0.84 : -seat.up * 0.68) - from) / deep) + 1);
  const found = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const n = seat.tint * 131 + r * 17 + c;
      const step = cols > 1 ? usable / (cols - 1) : 0;
      const shift = cols > 3 ? (r % 2) * 0.5 - 0.25 + (chance(p.seed, n) - 0.5) * 0.36 : (chance(p.seed, n) - 0.5) * 0.12;
      const side = cols > 1 ? c - (cols - 1) / 2 : 0;
      const x = seat.cx + clamp((side + shift) * step, -usable / 2, usable / 2);
      const bend = cols > 3 ? 1 - 0.35 * Math.abs((side * 2) / cols) ** 2 : 1; // 两头的岸矮一些
      const y = from + r * deep * bend + chance(p.seed, n + 50) * 2;
      found.push({ x, y: seat.mid + (below ? y : -y), far: Math.abs(side * step) / (seat.width / 2) + r * 0.3 + chance(p.seed, n + 90) * 0.25 });
    }
  }
  // 上面或下面也接着屏：当中给桥让出一条路
  const clear = seat.split || seat.beside[below ? "down" : "up"] ? found.filter((spot) => Math.abs(spot.x - seat.cx) > 12 * size) : found;
  return (clear.length ? clear : found).sort((a, b) => a.far - b.far);
}

// 自己的楼只有自己那块屏知道是哪几件；树大家都算得出来。各占各的地方，不会叠在一起。
// from 可以每块屏不一样：给一个函数，返回 [离中线多远, 是不是在下面]
export function furnish(p, from) {
  for (const seat of p.seats) {
    const all = plots(p, seat, ...(typeof from === "function" ? from(seat) : [from]));
    const mine = Math.min(7, Math.max(3, Math.ceil(all.length * 0.55)), all.length);
    seat.homes = all.slice(0, mine);
    seat.woods = all.slice(mine, mine + 16).map((spot, n) => ({ ...spot, name: treeOf(seat, chance(p.seed, seat.tint * 77 + n)), size: 0.62 + chance(p.seed, seat.tint * 55 + n) * 0.22 }));
  }
}

// 一家的树和楼。cast 是 [y, 画]，画之前按 y 排
export function cast(list, g, p, seat, view, t) {
  for (const w of seat.woods) list.push([w.y, () => view.art.model(g, w.name, w.x, w.y, w.size * seat.size)]);
  if (seat.i !== view.seat) return;
  view.own.slice(0, seat.homes.length).forEach((thing, n) => {
    const { x, y } = seat.homes[n];
    const since = view.picked === n && seat.called ? (t - seat.called) / 1000 : 0;
    const born = spring((t - view.since) / 1000 - 0.05 - n * 0.07);
    list.push([y, () => view.art.thing(g, thing.icon, seat.tint, x, y - hop(since / 0.4, 7), 0.8 * seat.size * born, pop(since - 0.35))]);
    if (since > 0) list.push([999, () => ring(g, x, y - 6, since, 24 * seat.size)]);
  });
}

// 他的树：roll 从 0 到 1
export const treeOf = ({ taste: { trees } }, roll) => trees[Math.floor(roll * trees.length)];

// 他自己那块屏里飘着的东西，一直在飘
export function air(g, p, view, t) {
  const s = p.seats[view.seat];
  const count = Math.round(clamp((s.width * (s.foot - s.top)) / 700, 9, 26));
  drift(g, s.taste.bit, t, p.seed + s.tint, { cx: s.cx, cy: s.cy, wide: s.width, high: (s.foot - s.top) * 0.96, count, size: s.size * 1.15, a: 0.95 });
}

// 画一个人：按他的爱好动，身边跟着他的东西，走到谁的屏里就带到谁那儿。停下来以后（p.rest）回到原地
export function person(g, p, view, seat, x, y, size, squash, t, u) {
  const [dx, up, lean] = gait(seat.taste.move, t, seat.tint, clamp(u * 2) * clamp((p.rest - u) * 2));
  drift(g, seat.taste.bit, t, p.seed + seat.tint * 7 + 3, { cx: x, cy: y - 15 * size, wide: 24 * size, high: 24 * size, count: 4, size: 0.85 * size, a: clamp(u * 2) });
  g.save();
  g.translate(x, y);
  g.rotate(lean);
  g.translate(-x, -y);
  view.art.person(g, seat.tint, x + dx * size, y - up * size, size, squash);
  g.restore();
}

export const act = (list) => list.sort((a, b) => a[0] - b[0]).forEach(([, draw]) => draw());
// 每一家的那座楼在自己屏上的位置，别人的屏不知道是哪座，就从正中出发
export const homeOf = (seat, view) => (seat.i === view.seat && seat.homes[view.picked]) || seat.homes[0];
export const secondsSince = (at, t) => (at ? (t - at) / 1000 : -1);

// 摆朋友送来的东西：在自己的小人两边，一左一右往外排
export function shelfSpots(p, seat, count) {
  const step = Math.min(17 * seat.size, seat.width * 0.28);
  const most = Math.max(1, Math.floor((seat.width / 2 - 8 * seat.size) / step));
  return Array.from({ length: count }, (_, n) => {
    const col = 1 + (Math.floor(n / 2) % most);
    return [seat.cx + (n % 2 ? 1 : -1) * step * col, seat.mid + seat.down * 0.46 + Math.floor(n / 2 / most) * 9 * seat.size - (n % 2) * 0.1];
  });
}

export const colorOf = (seat) => TINTS[seat.tint % TINTS.length];
