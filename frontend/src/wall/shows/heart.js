import { alpha, C, clamp, lerp, mix } from "../clay/colors.js";
import { ground, hop, path, pop, ring, sea } from "../clay/land.js";
import { shower } from "../clay/taste.js";
import { chance, GAP } from "../world.js";
import { glide, SETTLED, snap, spring, swell } from "./feel.js";
import { act, air, person, plan, secondsSince, treeOf } from "./plan.js";

// 一颗心：每人的岛各变成心的一块，拼起来是跨满所有屏的一整颗，缝就在边框上。小人走到对方那一块去。
const T = { melt: 0.2, beats: [1.9, 2.55], walk: 3.2, walked: 1.8, part: 5.7 };
const COUNT = 96; // 一圈取多少个点
const TAU = Math.PI * 2;
const DESIGN = 3.35; // 心一格有这么多毫米时，东西是原来的大小

// 心的边，宽 32 格、高 29 格，正中是 0。从上面的凹口往右转一圈
const edge = (a) => [16 * Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) - 2.4];
const WHOLE = Array.from({ length: COUNT * 2 }, (_, i) => edge((i / COUNT / 2) * TAU));

// 东西在自己岛上的位置，几分之几个半径
const THINGS = [[0.02, 0.12], [-0.42, -0.36], [0.44, -0.3], [-0.68, 0.24], [-0.4, 0.6]];
const WOODS = [[0.74, 0.2], [0.44, 0.62], [0.02, -0.66]];

// 只留下某条线一侧的那部分
function cut(points, axis, line, keep) {
  const inside = (q) => (q[axis] - line) * keep >= 0;
  return points.flatMap((a, i) => {
    const b = points[(i + 1) % points.length];
    if (inside(a) === inside(b)) return inside(a) ? [a] : [];
    const f = (line - a[axis]) / (b[axis] - a[axis]);
    const on = [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
    return inside(a) ? [a, on] : [on];
  });
}

// 沿着边均匀取 COUNT 个点
function even(points) {
  const far = [0];
  for (let i = 1; i <= points.length; i++) far.push(far[i - 1] + Math.hypot(points[i % points.length][0] - points[i - 1][0], points[i % points.length][1] - points[i - 1][1]));
  let k = 0;
  return Array.from({ length: COUNT }, (_, i) => {
    const want = (far.at(-1) * i) / COUNT;
    while (far[k + 1] < want) k++;
    const [a, b, f] = [points[k], points[(k + 1) % points.length], (want - far[k]) / (far[k + 1] - far[k] || 1)];
    return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
  });
}

const holds = (points, x, y) =>
  points.reduce((odd, [ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length];
    return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd;
  }, false);

// 自己屏里的那一块上，哪些地方站得下
function spots(s, piece, size) {
  const found = [];
  const step = 3 * size;
  for (let x = s.x + 9 * size; x <= s.x + s.width - 9 * size; x += step) {
    for (let y = s.top + 20 * size; y <= s.foot - 5 * size; y += step) {
      const room = [[-7, 0], [7, 0], [0, -6], [0, 5]].every(([dx, dy]) => holds(piece, x + dx * size, y + dy * size));
      if (room) found.push([x, y]);
    }
  }
  return found;
}

// 其中互相离得远的几个位置：前五个放楼，三个放树，最后一个站人
function spread(s, piece, size) {
  const found = spots(s, piece, size);
  if (!found.length) found.push([piece.reduce((sum, q) => sum + q[0], 0) / piece.length, piece.reduce((sum, q) => sum + q[1], 0) / piece.length]);
  const middle = found.reduce((sum, q) => [sum[0] + q[0] / found.length, sum[1] + q[1] / found.length], [0, 0]);
  const near = (q) => Math.hypot(q[0] - middle[0], q[1] - middle[1]);
  const picked = [found.reduce((a, b) => (near(b) < near(a) ? b : a))];
  while (picked.length < 9) {
    // 离已经放下的都远，又不要太靠边
    const score = (q) => Math.min(26 * size, ...picked.map((o) => Math.hypot(q[0] - o[0], (q[1] - o[1]) * 1.3))) - near(q) * 0.06;
    picked.push(found.reduce((a, b) => (score(b) > score(a) ? b : a)));
  }
  return picked;
}

export function world(wall) {
  const p = plan(wall);
  const { seats, band, width, high, deep, flat } = p;
  const n = seats.length;
  let [cx, cy] = [width / 2, flat ? -band * 0.06 : (high + deep) / 2];
  let kx = (width * 0.485) / 16;
  let ky = ((flat ? seats.reduce((sum, s) => sum + s.height, 0) / n : deep - high) * 0.86) / 29;
  if (n === 1) kx = ky = Math.min(kx * 0.84, ky);
  if (n === 2) {
    // 两块屏：心是正的，凹口或腰正好在缝上
    const [a, b] = seats;
    if (flat) {
      cx = (a.x + a.width + b.x) / 2;
      kx = ky = Math.min((Math.min(a.width, b.width) * 0.84) / 16, (band * 0.73) / 27);
    } else {
      cx = (Math.max(a.x, b.x) + Math.min(a.x + a.width, b.x + b.width)) / 2;
      cy = (a.foot + b.top) / 2;
      ky = (Math.min(a.height, b.height) * 0.8) / 14.6;
      [kx, ky] = [Math.min(kx, ky * 1.2), Math.min(ky, kx * 2)];
    }
  } else if (n > 2) [kx, ky] = [Math.min(kx, ky * 5), Math.min(ky, kx * 4)];
  // 凹口和尖要落在屏里，藏在边框后面就看不出是心了；左右两半因此可以不一样宽
  let [left, right] = [kx, kx];
  if (flat && n > 2) {
    const home = seats.reduce((a, b) => (Math.abs(b.cx - cx) < Math.abs(a.cx - cx) - 1e-6 ? b : a));
    const inset = Math.min(50, home.width * 0.4);
    const to = clamp(cx, home.x + inset, home.x + home.width - inset);
    [left, right, cx] = [kx + (to - cx) / 16, kx - (to - cx) / 16, to];
  }
  const heart = WHOLE.map(([x, y]) => [cx + x * (x < 0 ? left : right), cy + y * ky]);
  const grown = clamp(Math.sqrt(kx * ky) / DESIGN, 0.7, 1.5);
  for (const s of seats) {
    s.ry = Math.min((s.foot - s.top) * 0.33, s.width * 0.46);
    s.rx = Math.min(s.width * 0.42, s.ry * 1.5);
    s.cy = (s.top + s.foot) * 0.5 + 2;
    s.homes = THINGS.map(([x, y]) => ({ x: s.cx + x * s.rx, y: s.cy + y * s.ry }));
    s.partner = seats[n - 1 - s.i];
    // 有邻居的那边切在缝的正中，没有邻居的不切
    let piece = heart;
    const { left, right, up, down } = s.beside;
    if (left) piece = cut(piece, 0, s.x - GAP / 2, 1);
    if (right) piece = cut(piece, 0, s.x + s.width + GAP / 2, -1);
    if (up) piece = cut(piece, 1, s.top - GAP / 2, 1);
    if (down) piece = cut(piece, 1, s.foot + GAP / 2, -1);
    s.inside = piece.length > 2;
    if (!s.inside) continue;
    s.piece = even(piece);
    const [mx, my] = [0, 1].map((axis) => s.piece.reduce((sum, q) => sum + q[axis], 0) / COUNT);
    s.start = Math.atan2(s.piece[0][1] - my, s.piece[0][0] - mx);
    // 分到的地方小，东西就小一点
    const roomy = spots(s, piece, 0.6).length * 1.8 ** 2;
    s.grown = clamp(Math.sqrt(roomy / 9) / 14, 0.5, Math.min(grown, s.size * 1.1));
    s.spots = spread(s, piece, s.grown);
  }
  return { ...p, cx, cy, kx, ky, heart, grown, rest: T.part + 2.1 + SETTLED / 2 };
}

export const back = (g, p) => sea(g, p);

const round = (s) =>
  Array.from({ length: COUNT }, (_, i) => {
    const a = (s.start ?? 0) + (i / COUNT) * TAU;
    const wave = 1 + 0.05 * Math.sin(2 * a + s.tint * 1.8 + 0.4) + 0.04 * Math.sin(3 * a + s.tint * 1.8 + 0.4);
    return [s.cx + Math.cos(a) * s.rx * wave, s.cy + Math.sin(a) * s.ry * wave];
  });

export function life(g, p, view, t, epoch) {
  const { seats, cx, cy, kx, ky, grown } = p;
  const me = seats[view.seat];
  const u = epoch === null ? -1 : (t - epoch) / 1000;
  // 变成心走多远了；late 让每件东西前后错开
  const melt = (late = 0) => swell(u - T.melt - late) * (1 - snap(u - T.part - late * 0.5));
  const beat = T.beats.reduce((sum, b) => sum + (u > b ? 0.16 * Math.exp(-(u - b) * 6) * Math.sin(Math.min(Math.PI, (u - b) * 9)) : 0), 0);
  const bloom = clamp(melt()) ** 2;
  const pulse = ([x, y], big = 1 + beat) => [cx + (x - cx) * big, cy + (y - cy) * big];

  // 心跳：心形的浪一圈圈推到每块屏的边上
  for (const b of T.beats) {
    for (const late of [0, 0.22]) {
      const q0 = (u - b - late) / 1.5;
      if (q0 <= 0 || q0 >= 1) continue;
      g.strokeStyle = alpha(late ? "#ffffff" : "#ffc2d4", 0.95 * (1 - q0));
      g.lineWidth = 4 * (1 - q0 * 0.6);
      g.stroke(path(p.heart.map((q) => pulse(q, 1.1 + 1.6 * glide(q0, 1)))));
    }
  }

  const lands = seats.map((s) => {
    const m = s.inside ? melt() : 0;
    const shape = path(round(s).map(([x, y], i) => {
      const [hx, hy] = m ? pulse(s.piece[i]) : [x, y];
      return [lerp(x, hx, m), lerp(y, hy, m)];
    }));
    const spots = [[0, 0, s.taste.ground[0]], [-0.45, -0.4, s.taste.ground[0]], [0.45, 0.4, s.taste.ground[1]]].map(([x, y, c], n) => {
      const [hx, hy] = m ? pulse(s.spots[n]) : [0, 0];
      return [lerp(s.cx + x * s.rx, hx, m), lerp(s.cy + y * s.ry, hy, m), s.ry * (n ? 1.2 : 2.2), mix(c, "#ffb0c8", bloom * 0.25)];
    });
    return { shape, color: mix(C.grass, "#ff9dbb", bloom), spots };
  });
  // 都变过来以后就是一整颗，边上没有接痕
  const joined = u > T.beats[0] - 0.4 && u < T.part;
  ground(g, joined ? [{ shape: path(p.heart.map((q) => pulse(q))), color: lands[0].color, spots: lands.flatMap((land) => land.spots) }] : lands);

  // 中间一段沙路，把两半连起来
  const path0 = cy + 5 * grown;
  const road = p.flat && seats.length === 2 ? clamp(melt(0.5)) : 0;
  if (road > 0.02) {
    g.strokeStyle = C.road;
    g.lineCap = "round";
    g.lineWidth = 8 * road * grown;
    g.beginPath();
    g.moveTo(cx - 20 * road * grown, path0);
    g.lineTo(cx + 20 * road * grown, path0);
    g.stroke();
  }

  const list = [];
  const walk = glide(u - T.walk, T.walked);
  const steps = walk > 0 && walk < 1 ? Math.abs(Math.sin(walk * 20)) * 3 : 0;
  // 一件东西从岛上跳到心里第 to 个位置，分开时再跳回来
  const fly = (s, [x0, y0], to, late, high) => {
    const [x, y] = [s.cx + x0 * s.rx, s.cy + y0 * s.ry];
    if (!s.inside) return [x, y, 0];
    const q = melt(late);
    const [hx, hy] = pulse(s.spots[to]);
    const reach = high + Math.hypot(hx - x, hy - y) * 0.12; // 跳得远就跳得高
    const up = hop((u - T.melt - late) / 0.5, reach) + hop((u - T.part - late * 0.5) / 0.45, reach * 0.7);
    return [lerp(x, hx, q), lerp(y, hy, q), up];
  };
  for (const s of seats) {
    const size = (late) => lerp(s.size, s.grown ?? s.size, melt(late));
    const own = s.i === view.seat ? view.own.slice(0, THINGS.length) : [];
    const chosen = own.length ? view.picked : -1;
    // 自己那几座只有自己屏上有；心在别人屏里时它们留在岛上，只带点过的那一座去
    own.forEach((thing, n) => {
      if (n === chosen && s.called && u > 0) return;
      const born = spring((t - view.since) / 1000 - 0.05 - n * 0.07);
      const since = n === chosen && s.called ? (t - s.called) / 1000 : 0;
      // 点过的那座去第一个位置，原来在那儿的换到它空出来的地方
      const [x, y, up] = fly(s, THINGS[n], n === 0 && chosen > 0 ? chosen : n, 0.04 + n * 0.04, 8);
      list.push([y, () => view.art.thing(g, thing.icon, s.tint, x, y - up - hop(since / 0.4, 7), 0.78 * size(0.04 + n * 0.04) * born, pop(since - 0.35))]);
      if (since > 0) list.push([999, () => ring(g, x, y - 6, since, 24)]);
    });
    if (u > 0 && s.thing) {
      const [x, y, up] = fly(s, THINGS[Math.max(0, chosen)], 0, 0.1, 12);
      // 别的屏不知道它本来在哪儿，等它离开原来那块屏才画
      if (s === me || x < s.x || x > s.x + s.width || y < s.top || y > s.foot) list.push([y, () => view.art.thing(g, s.thing, s.tint, x, y - up, 0.84 * size(0.1), pop(u - T.melt - 0.6))]);
    }
    WOODS.forEach((from, n) => {
      const late = 0.06 + n * 0.05;
      const [x, y, up] = fly(s, from, 5 + n, late, 7);
      const name = treeOf(s, chance(p.seed, s.tint * 9 + n));
      list.push([y, () => view.art.model(g, name, x, y - up, 0.7 * size(late), s.inside ? pop(u - T.melt - late - 0.45) : 0)]);
    });

    // 小人走过缝，到对面那半边去；分开以后就住在对方岛上
    const [out, home0] = [glide(u - T.melt - 0.3, 1.7), glide(u - T.part, 1.5)];
    const q = s.inside && s.partner.inside ? melt(0.3) : 0;
    const along = (v) => (v > 0 && v < 1 ? Math.abs(Math.sin(v * 24)) * 3 : 0);
    const to = s.partner;
    const parted = u > T.part;
    const base = parted ? to : s;
    const nest = [base.cx - 0.2 * base.rx, base.cy + 0.8 * base.ry];
    const spot = (q) => pulse(q.inside ? [q.spots[8][0] + (s.i % 2 ? 4 : -4), q.spots[8][1] + (s.i % 2) * 2] : nest);
    const [ax, ay] = spot(s);
    const [bx, by] = spot(to);
    const [x, y] = [lerp(nest[0], lerp(ax, bx, walk), q), lerp(nest[1], lerp(ay, by, walk), clamp(q * 2.2))];
    const cheer = hop(secondsSince(s.called, t) / 0.5 - 0.6, 5) + T.beats.reduce((sum, b) => sum + hop((u - b) / 0.4, 5), 0);
    const wave = parted ? hop((u - T.part - 1.6) / 0.45, 6) + hop((u - T.part - 2.05) / 0.4, 3) : 0;
    list.push([y, () => person(g, p, view, s, x, y - (to === s ? 0 : steps) - (s.inside ? 0 : along(out) + along(home0)) - cheer - wave, 0.84 * lerp(base.size, s.grown ?? base.size, q), 0, t, u)]);
  }
  act(list);
  air(g, p, view, t);
  T.beats.forEach((b) => shower(g, seats.map((s) => s.taste), cx, cy, u - b - 0.05, 62 * grown, 26));
}

export const still = () => 3.1;
export const kept = (p, i) => (p.seats[i].partner === p.seats[i] ? p.seats.filter((s) => s.i !== i) : [p.seats[i].partner]).map((s) => ({ kind: "guest", tint: s.tint }));
