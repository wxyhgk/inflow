import { alpha, C, clamp, dark, lerp, lit } from "../clay/colors.js";
import { ground, hop, path, pop, sea } from "../clay/land.js";
import { flag } from "../clay/studio.js";
import { glide, SETTLED, spring, swell } from "./feel.js";
import { shower } from "../clay/taste.js";
import { chance } from "../world.js";
import { act, air, around, cast, colorOf, furnish, homeOf, meadows, person, plan, secondsSince, strip, treeOf } from "./plan.js";

// 围成一个圈：每个人牵着自己那栋楼，一个接一个拉起手，在后面合拢，合上的一刻弹一下；
// 然后整圈慢慢转，走一圈多一格，停下时每块屏前站着的是朋友。
const TAU = Math.PI * 2;
const T = { reach: 0.25, close: 1.7, meet: 2.75, turn: 3.7 }; // 开始拉手、最后一段往后合、合上、开始转
const BEAD = 9; // 手里牵的彩带上，隔多少毫米一面小旗

// at 是每块屏对着圈上的哪儿，从小到大；even 是把圈平均分开。u 每加 1 就到下一个人那儿，加 n 正好一圈
function places(at) {
  const n = at.length;
  const middle = at.reduce((sum, a) => sum + a, 0) / n;
  const point = (i) => at[((i % n) + n) % n] + Math.floor(i / n) * TAU;
  const slope = (i) => {
    const [a, b] = [point(i) - point(i - 1), point(i + 1) - point(i)];
    return (2 * a * b) / (a + b);
  };
  const line = (u) => {
    const i = Math.floor(u);
    const f = u - i;
    return (2 * f ** 3 - 3 * f ** 2 + 1) * point(i) + (f ** 3 - 2 * f ** 2 + f) * slope(i) + (3 * f ** 2 - 2 * f ** 3) * point(i + 1) + (f ** 3 - f ** 2) * slope(i + 1);
  };
  const even = (u) => middle + ((u - (n - 1) / 2) * TAU) / n;
  return (u, k) => lerp(line(u), even(u), k);
}

// 圈要从每块屏里穿过。一排时是一个压扁的圈，人站在前面那半边；上下也有屏时就按每块屏的正中撑开
function shapeOf(p, size) {
  const { seats, band, flat } = p;
  const [cx, middle] = [p.width / 2, (p.high + p.deep) / 2]; // p.cx、p.cy 是几块屏碰头的地方，圈要的是整片的正中
  const most = p.width / 2 - 8 * size;
  if (flat) {
    const rx = Math.max(30, most);
    const at = around(p, rx);
    return { flat, cx, cy: seats[0].mid + band * 0.03, rx, ry: Math.min(band * 0.2, rx * 0.62), at };
  }
  // 试一遍大小，挑离每块屏的正中都最近、又最圆的那个
  const tall = (p.deep - p.high) / 2 - 16 * size;
  const near = (rx, ry) => {
    const flatten = seats.map((seat) => ({ seat, cx: ((seat.cx - cx) / rx) * 100, cy: ((seat.cy - middle) / ry) * 100 }));
    const at = around({ flat, cx: 0, cy: 0, seats: flatten }).map((one) => ({ seat: one.seat.seat, a: one.a }));
    const off = at.map(({ seat, a }) => Math.max(Math.abs(cx + Math.sin(a) * rx - seat.cx) / seat.width, Math.abs(middle + Math.cos(a) * ry - seat.cy) / (seat.foot - seat.top)));
    return { flat, cx, cy: middle, rx, ry, at, cost: Math.max(...off) + (0.2 * Math.abs(rx - ry)) / Math.max(rx, ry) };
  };
  const sizes = [0.45, 0.55, 0.65, 0.75, 0.85, 0.95, 1];
  return sizes.flatMap((k) => sizes.map((q) => near(most * k, tall * q))).reduce((one, two) => (two.cost < one.cost ? two : one));
}

// 不是一排时，圈会从屏幕中间穿过：楼和树都让开它，也让开朋友要放东西的地方
function settle(p) {
  const track = Array.from({ length: 90 }, (_, i) => spot(p, (i / 90) * TAU));
  for (const s of p.seats) {
    const step = 17 * s.size;
    const [cols, rows] = [s.width - 24 * s.size, s.foot - s.top - 36 * s.size].map((long) => Math.max(1, Math.floor(long / step)));
    const free = [];
    for (let c = 0; c <= cols; c++) {
      for (let r = 0; r <= rows; r++) {
        const n = s.tint * 131 + c * 17 + r;
        const x = s.cx + (c - cols / 2) * step + (chance(p.seed, n) - 0.5) * 4;
        const y = (s.top + s.foot) / 2 + 8 * s.size + (r - rows / 2) * step + (chance(p.seed, n + 50) - 0.5) * 4;
        const [gx, gy] = giftOf(p, s);
        const room = Math.min(...track.map(([a, b]) => Math.hypot(a - x, (b - y) * 1.1)));
        if (room > 15 * p.size && Math.hypot(gx - x, gy - y) > 17 * s.size) free.push({ x, y, far: Math.hypot(x - s.cx, y - s.cy) });
      }
    }
    free.sort((a, b) => a.far - b.far);
    if (!free.length) free.push({ x: s.cx, y: s.top + 20 * s.size });
    s.homes = free.slice(0, Math.min(7, Math.max(3, Math.ceil(free.length * 0.5))));
    s.woods = free.slice(s.homes.length, s.homes.length + 14).map((at, n) => ({ ...at, name: treeOf(s, chance(p.seed, s.tint * 77 + n)), size: 0.62 + chance(p.seed, s.tint * 55 + n) * 0.22 }));
  }
}

export function world(wall) {
  const p = plan(wall);
  const { seats } = p;
  const n = seats.length;
  const size = Math.min(p.size * 1.2, ...seats.map((s) => s.width / 41)); // 大家在圈上一样大，最窄的屏也放得下
  const { at, cost, ...shape } = shapeOf(p, size);
  const ring = at.map((one) => one.seat); // 圈上的次序
  const by = n + 1;
  const step = 0.7 + 3 / n; // 转一格隔多久：屏多就快一点，转一圈总在五六秒
  const long = by * step + 1.6;
  const stop = T.turn + long + 0.2;
  const made = {
    ...p, ...shape, size, ring, by, step, long, stop, place: places(at.map((one) => one.a)), land: strip(p),
    giver: (i) => ring[(((ring.indexOf(seats[i]) - by) % n) + n) % n], // 最后站在第 i 块屏前面的是谁
    rest: stop + 1.6 + SETTLED,
  };
  if (shape.flat) furnish(p, shape.ry - p.band * 0.03 + 15 * size);
  else settle(made);
  return made;
}

// 朋友留下的那座小的放在哪儿：一排时在圈的外面，不然就在他脚边
function giftOf(p, s) {
  const y = p.flat ? p.cy + p.ry : spot(p, p.place(p.ring.indexOf(s), 0))[1];
  return [s.cx, Math.min(y + 18 * p.size, s.foot - 6 * s.size)];
}

// 圈上的一点。wide 是撑开多少，a 是 0 在最前面、π 在最后面
export const spot = (p, a, wide = 1) => [p.cx + Math.sin(a) * p.rx * wide, p.cy + Math.cos(a) * p.ry * wide];
const oval = (p, far) => path(Array.from({ length: 120 }, (_, i) => [p.cx + Math.sin((i / 120) * TAU) * (p.rx + far), p.cy + Math.cos((i / 120) * TAU) * (p.ry + far * 0.62)]));

export function back(g, p) {
  sea(g, p);
  ground(g, [
    { shape: p.land.shape, color: C.grass, spots: meadows(p) },
    { shape: oval(p, 15 * p.size), color: C.grass, spots: meadows(p) },
  ]);
  // 脚下踩出来的一圈小路
  g.lineJoin = "round";
  for (const [wide, color] of [[14, lit(C.grass, 0.35)], [9, C.road], [6.4, "#fffaf0"]]) {
    g.strokeStyle = color;
    g.lineWidth = wide * p.size;
    g.stroke(oval(p, 0));
  }
}

// 开始后第 u 秒，圈是什么样：转了几格、分得多匀、撑开多少、合上多少
export function pose(p, u) {
  if (u < 0) return { turn: 0, even: 0, wide: 1, sway: 0 };
  const v = u - T.turn;
  // 一步一格，前一步没停下一步就接上，所以是慢慢转的；最后一步冲过一点再弹回来
  const last = 0.12;
  const steps = Array.from({ length: p.by }, (_, k) => glide(v - k * p.step, p.step * 2.6) * (k === p.by - 1 ? 1 - last : 1));
  const turn = steps.reduce((sum, one) => sum + one, 0) + last * swell(v - p.by * p.step);
  const even = glide(u - T.reach - 0.2, T.meet - T.reach - 0.2) * (1 - glide(v - (p.by - 1.4) * p.step, p.step * 1.4 + 1.6));
  const since = u - T.meet;
  const wide = 1 - 0.09 * glide(u - T.close, T.meet - T.close) * (since < 0 ? 1 : 0) + (since < 0 ? 0 : -0.09 * Math.exp(-since * 4.2) * Math.cos(since * 13));
  const sway = v > 0 ? clamp(v * 1.5) * clamp((p.long + 0.2 - v) * 1.2) : 0;
  return { turn, even, wide, sway };
}

// 每个人在圈上的角度，和从他的手到下一个人的手那一段
export function chain(p, u) {
  const { turn, even, wide, sway } = pose(p, u);
  const n = p.seats.length;
  const lean = (a, far) => (far * p.size) / Math.hypot(p.rx * Math.cos(a), p.ry * Math.sin(a) + 1e-6);
  const units = p.ring.map((s, k) => {
    const [was, a, next] = [-1, 0, 1].map((far) => p.place(k + turn + far, even));
    // 挨得太近就站紧一点，手不会伸到邻居那边去
    const [l, r] = [Math.min(lean(a, 15.5), (a - was) * 0.45), Math.min(lean(a, 12.5), (next - a) * 0.45)];
    return { a, i: s.i, k, house: a - l * 0.49, who: a + r * 0.56, left: a - l, right: a + r };
  });
  const links = units.map((one, i) => ({ i, from: one.right, to: units[(i + 1) % n].left + (i === n - 1 ? TAU : 0) }));
  return { units, links, wide, sway };
}

const deepOf = (a) => 0.92 + 0.12 * Math.cos(a); // 转到后面就小一点
const HAND = 7.4; // 手有多高

// 一段手拉手的彩带，f 从 0 到 1；wave 让它跟着步子轻轻晃
export function ribbon(p, link, wide, f, u, sway = 0) {
  const a = lerp(link.from, link.to, f);
  const [x, y] = spot(p, a, wide);
  const sag = Math.min(4.5, Math.abs(link.to - link.from) * p.rx * 0.05) * 4 * f * (1 - f);
  return [x, y - (HAND * deepOf(a) - sag + sway * Math.sin(u * 6 + a * 3) * 0.9) * p.size, y, a];
}

const arm = (g, points, color, thick) => {
  g.lineCap = g.lineJoin = "round";
  g.strokeStyle = color;
  g.lineWidth = thick;
  g.beginPath();
  const [[ax, ay], [bx, by], [cx, cy]] = points;
  g.moveTo(ax, ay);
  g.quadraticCurveTo(bx, by, cx, cy);
  g.stroke();
};
const dot = (g, x, y, r, color) => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
};

export function life(g, p, view, t, epoch) {
  const { seats, size } = p;
  const s = seats[view.seat];
  const n = seats.length;
  const u = epoch === null ? -1 : (t - epoch) / 1000;
  const near = (x, reach, y = s.foot) => x > s.x - reach && x < s.x + s.width + reach && y > s.top - reach && y < s.foot + reach * 2;
  const { units, links, wide, sway } = chain(p, u);
  const clasp = lerp(links[n - 1].from, links[n - 1].to, 0.5); // 最后一段的正中，两头在这儿碰上

  // 合上的一刻，光一圈圈荡开
  for (const late of [0, 0.2]) {
    const q = (u - T.meet - late) / 1.1;
    if (q <= 0 || q >= 1) continue;
    g.strokeStyle = alpha("#ffffff", 0.9 * (1 - q));
    g.lineWidth = 5 * size * (1 - q);
    g.stroke(oval(p, 26 * size * glide(q, 1)));
  }

  const list = [];
  cast(list, g, p, s, view, t);
  // 手：从左到右一段段接上，最后一段从两头往后面合
  for (const link of u > 0 ? links : []) {
    const last = link.i === n - 1;
    const grown = last ? glide(u - T.close, T.meet - T.close) : spring(u - T.reach - link.i * (0.9 / n));
    const reach = clamp(grown) / 2;
    if (reach <= 0.01) continue;
    const long = Math.abs(link.to - link.from) * p.rx * 0.8;
    const beads = Math.max(3, Math.round(long / (BEAD * size)));
    const steps = beads * 4;
    const [one, two] = [colorOf(p.ring[link.i]), colorOf(p.ring[(link.i + 1) % n])];
    const on = (f) => ribbon(p, link, wide, f, u, sway);
    for (let k = 0; k < steps; k++) {
      const [f, h] = [k / steps, (k + 1) / steps];
      if (h > reach && f < 1 - reach) continue;
      const [a, b] = [on(f), on(h)];
      if (!near(a[0], 12 * size, a[1])) continue;
      const color = f < 0.5 ? one : two;
      list.push([a[2] - 0.5, () => {
        g.lineCap = "round";
        g.lineWidth = 1.9 * size * deepOf(a[3]);
        g.strokeStyle = color;
        g.beginPath();
        g.moveTo(a[0], a[1]);
        g.lineTo(b[0], b[1]);
        g.stroke();
        if (k % 4 !== 2) return;
        const big = size * deepOf(a[3]);
        g.save();
        g.translate(a[0], a[1]);
        g.rotate(sway * Math.sin(u * 6 + a[3] * 3) * 0.25);
        g.fillStyle = (k >> 2) % 2 ? (f < 0.5 ? C.hot : C.pink) : color;
        g.beginPath();
        g.roundRect(-2.3 * big, 0.6 * big, 4.6 * big, 5 * big, [0.6 * big, 0.6 * big, 2.3 * big, 2.3 * big]);
        g.fill();
        g.restore();
      }]);
    }
  }

  // 人和他的楼
  for (const one of units) {
    const q = seats[one.i];
    const born = secondsSince(q.called, t) - 0.35;
    const [wx, wy] = spot(p, one.who, wide);
    const [hx, hy] = spot(p, one.house, wide);
    if (!near(wx, 26 * size, wy) && !near(hx, 26 * size, hy)) continue;
    const away = Math.acos(clamp(Math.cos(one.a - clasp), -1, 1)) * 0.16; // 弹的那一下从合拢的地方传到前面
    const cheer = hop((u - T.meet - away) / 0.45, 7) + hop((u - T.meet - away - 0.5) / 0.35, 3) + hop((u - p.stop - 0.1 - one.k * 0.08) / 0.45, 6);
    const step = sway * Math.abs(Math.sin(u * 6 + one.k * 1.7)) * 2;
    const land = pop(u - T.meet - away - 0.4) + pop(u - p.stop - 0.5 - one.k * 0.08);
    const [k, kh] = [size * deepOf(one.who), size * deepOf(one.house)];
    const shirt = colorOf(q);
    const joined = u > 0 ? clamp(spring(u - T.reach + 0.2)) : 0;
    const hello = hop(secondsSince(q.called, t) / 0.5 - 0.6, 5);
    const py = wy - (cheer + step + hello) * size;
    list.push([wy, () => {
      if (joined > 0.02) {
        // 两只手：一只牵自己的楼，一只伸给下一个人
        const [right, left] = [ribbon(p, links[one.k], wide, 0, u, sway), ribbon(p, links[(one.k + n - 1) % n], wide, 1, u, sway)];
        const mid = [lerp(hx, wx, 0.52), lerp(hy, wy, 0.52) - 6.2 * size - step];
        const shoulder = [wx, py - 7 * k];
        const wall = [hx, hy - (6.6 + step) * kh];
        for (const [from, to, color] of [[wall, left, C.white], [wall, mid, C.white], [shoulder, mid, shirt], [shoulder, right, shirt]]) {
          const end = [lerp(from[0], to[0], joined), lerp(from[1], to[1], joined)];
          arm(g, [from, [lerp(from[0], end[0], 0.5), Math.max(from[1], end[1]) + 1.6 * size], end], lit(color, color === C.white ? -0.14 : -0.1), 2.3 * k);
          dot(g, end[0], end[1], 1.7 * k, color === C.white ? C.white : "#ffdcb8");
        }
      }
      person(g, p, view, q, wx, py, 0.98 * k, land, t, u);
    }]);
    if (born <= 0 || !q.thing || !near(hx, 18 * size, hy)) continue;
    const fly = clamp(born / 0.55);
    if (fly < 1) {
      // 从自己那座楼跳过来，只有自己的屏知道它本来在哪儿
      if (q !== s) continue;
      const home = homeOf(s, view);
      list.push([9000, () => view.art.thing(g, q.thing, q.tint, lerp(home.x, hx, fly), lerp(home.y, hy, fly) - hop(fly, 18 * size), 0.9 * kh, -0.1)]);
    } else list.push([hy - 0.1, () => view.art.thing(g, q.thing, q.tint, hx, hy - (cheer * 0.7 + step) * size, 0.9 * kh, pop(born - 0.55) + land)]);
  }
  act(list);

  air(g, p, view, t);
  shower(g, seats.map((q) => q.taste), ...spot(p, clasp, wide).map((v, i) => v - i * 8 * size), u - T.meet, 50 * size, 26);
  // 停下以后，面前的朋友留一座小的给我
  const gift = u - p.stop - 0.7;
  if (gift > 0) {
    const from = p.giver(s.i);
    const [hx, hy] = spot(p, units[p.ring.indexOf(from)].house);
    const [x, y] = giftOf(p, s);
    const fly = clamp(gift / 0.6);
    if (from.thing) {
      g.fillStyle = dark(0.12 * fly);
      g.beginPath();
      g.ellipse(x, y, 9 * s.size, 4 * s.size, 0, 0, 7);
      g.fill();
      view.art.thing(g, from.thing, from.tint, lerp(hx, x, fly), lerp(hy, y, fly) - hop(fly, 16 * size), 0.62 * s.size * lerp(0.4, 1, fly), pop(gift - 0.6));
      flag(g, x + 8 * s.size, y, from.tint, s.size * 0.8 * spring(gift - 0.7));
    }
    shower(g, [from.taste], x, y - 6, gift - 0.6, 30 * s.size, 14);
  }
}

export const still = (p) => p.stop + 0.65;
export const kept = (p, i) => {
  const { thing, tint } = p.giver(i);
  return [{ kind: "flag", icon: thing, tint }];
};
