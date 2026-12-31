import { alpha, C, clamp, dark, lerp, lit } from "../clay/colors.js";
import { BURST, burst, ground, hop, pop, sea } from "../clay/land.js";
import { lunchbox } from "../clay/studio.js";
import { GAP } from "../world.js";
import { glide, SETTLED, snap, spring } from "./feel.js";
import { act, around, cast, colorOf, furnish, homeOf, meadows, plan, secondsSince, strip } from "./plan.js";

// 圆桌：一张大圆桌横跨所有屏，菜在转盘上从一块屏转到下一块屏，转到谁面前谁打包带走。
const TAU = Math.PI * 2;
const FIRST = 0.9; // 桌子拼好以后，先自己转一下
const WAIT = 4.5; // 停下以后等人来拨多久
const AGAIN = 2.6; // 拨过之后再等多久
const PACK = 2.2; // 装盒、盖盖子
const HOME = 1.1; // 抱着盒子走回去

// 每块屏对着桌边的一个位置，at 是它们的角度。u 每走 1 就到下一个人面前，走完一圈正好是 n。
function places(at) {
  const n = at.length;
  const point = (i) => at[((i % n) + n) % n] + Math.floor(i / n) * TAU;
  const slope = (i) => {
    const [a, b] = [point(i) - point(i - 1), point(i + 1) - point(i)];
    return (2 * a * b) / (a + b);
  };
  // 经过每个位置、不倒退、快慢连得上的一条曲线
  return (u) => {
    const i = Math.floor(u);
    const f = u - i;
    const [a, b, da, db] = [point(i), point(i + 1), slope(i), slope(i + 1)];
    return (2 * f ** 3 - 3 * f ** 2 + 1) * a + (f ** 3 - 2 * f ** 2 + f) * da + (3 * f ** 2 - 2 * f ** 3) * b + (f ** 3 - f ** 2) * db;
  };
}

const longOf = (by) => 1.3 + Math.abs(by) * 0.42;

export function world(wall) {
  const p = plan(wall);
  const { seats, size, band, width } = p;
  // 不是一排时，桌子以几块屏交汇的地方为中心，上面的人坐在里面，下面的人坐在外面
  const [left, up] = [Math.min(p.cx, width - p.cx), Math.min(p.cy - p.high, p.deep - p.cy)];
  const rx = p.flat ? Math.max(40, width / 2 - 3 * size) : Math.max(24, Math.min(left - 3 * size, up * 1.3));
  const ry = p.flat ? Math.min(band * 0.21, rx * 0.5) : clamp(up - 58 * size, 22, rx * 1.35);
  const cy = p.flat ? -band * 0.02 : p.cy;
  const ring = around(p, rx - 15 * size);
  ring.forEach(({ seat, a }, turn) => {
    const below = !p.flat && Math.cos(a) > -0.2;
    const edge = cy + (below ? 1 : -1) * ry * Math.sqrt(1 - clamp((seat.cx - p.cx) / rx, -1, 1) ** 2);
    const { mid, up: high, down: low, foot } = seat;
    Object.assign(seat, { turn, below }, p.flat
      ? { sit: edge + 1, rest: foot * 0.42, box: cy + ry + 3 * size, put: foot * 0.44 }
      : below
        ? { sit: Math.min(foot - 6, Math.max(edge + 7 * size, seat.top + 22)), rest: mid + high * 0.3, box: edge - 4 * size, put: mid + high * 0.28 }
        : { sit: Math.max(seat.top + 20, Math.min(edge + 1, foot - 8)), rest: mid + low * 0.42, box: edge + 12 * size, put: mid + low * 0.44 });
  });
  furnish(p, (s) => (p.flat ? [ry - cy + 9 * size] : s.below ? [Math.max(4, s.sit - s.mid + 15 * size), true] : [Math.max(4, s.mid - s.sit + 9 * size)]));
  const n = seats.length;
  const spins = [{ by: n + 1, at: FIRST }, ...wall.spins.map(({ by, at }) => ({ by, at: Math.max(FIRST, (at - wall.epoch) / 1000) }))].map((one) => ({ ...one, long: longOf(one.by) }));
  // 装盒的时刻：之后才拨的不算
  let pack = spins[0].at + spins[0].long + WAIT;
  const counted = [spins[0]];
  for (const one of spins.slice(1)) {
    if (one.at >= pack - 0.2) break;
    counted.push(one);
    pack = Math.max(...counted.map(({ at, long }) => at + long)) + AGAIN;
  }
  const total = counted.reduce((sum, { by }) => sum + by, 0);
  const place = places(ring.map(({ a }) => a));
  // 大屏面前的桌子宽，中间各放一口锅；全是手机就只在正中那块放一口。不放在缝上
  const wide = seats.filter((s) => s.width > 120);
  const pots = p.flat
    ? (wide.length ? wide : [seats[Math.floor((n - 1) / 2)]]).map((s) => [s.cx, cy - ry * 0.18])
    : [[p.cx + Math.sin(ring[0].a) * rx * 0.4, cy + Math.cos(ring[0].a) * ry * 0.4]];
  return {
    ...p, rx, ry, cy, place, pots, spins: counted, pack, total, stop: Math.max(...counted.map(({ at, long }) => at + long)) + 0.5, land: strip(p),
    giver: (i) => ring[(((seats[i].turn - total) % n) + n) % n].seat, // 最后停在第 i 个人面前的是谁的菜
    rest: pack + PACK + HOME + SETTLED / 2,
  };
}

export function back(g, p) {
  sea(g, p);
  ground(g, [{ shape: p.land.shape, color: C.grass, spots: meadows(p) }]);
}

// 转了几格：先快后慢，最后一小格冲过一点再弹回来。几个人接着拨就叠在一起
const turned = (p, u) =>
  p.spins.reduce((sum, { by, at, long }) => {
    const last = Math.sign(by) * 0.4;
    return sum + (by - last) * glide(u - at, long) + last * spring(u - at - long * 0.32);
  }, 0);

function board(g, p, k, turn) {
  const { rx, ry, size } = p;
  const oval = (r, y, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(0, y, rx - r, ry - r * (ry / rx) - r * 0.25, 0, 0, 7);
    g.fill();
  };
  g.save();
  g.translate(p.cx, p.cy);
  g.scale(1, k);
  oval(-3, 9 * size, dark(0.18));
  oval(0, 6 * size, "#c95d22");
  oval(0, 0, C.orange);
  oval(6 * size, 0.4, lit(C.orange, -0.16));
  oval(7 * size, 0, "#ffffff");
  oval(9 * size, 0, C.gold);
  oval(10.5 * size, 0.5, C.hot);
  // 转盘边上的珠子跟着转，看得出它在动
  const beads = p.seats.length * 14;
  for (let i = 0; i < beads; i++) {
    const a = p.place((i / beads) * p.seats.length + turn);
    g.fillStyle = i % 2 ? "#ffffff" : C.orange;
    g.beginPath();
    g.arc(Math.sin(a) * (rx - 8 * size), Math.cos(a) * (ry - 8 * size * (ry / rx) - 2 * size), 1.3 * size, 0, 7);
    g.fill();
  }
  g.restore();
}

function plate(g, x, y, color, k) {
  if (k <= 0.01) return;
  const oval = (dy, w, h, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.ellipse(x, y + dy * k, w * k, h * k, 0, 0, 7);
    g.fill();
  };
  oval(1.8, 12, 6.6, dark(0.16));
  oval(0.8, 11.4, 6.2, "#dfe6f2");
  oval(0, 11.4, 6.2, "#ffffff");
  oval(0, 9.2, 4.8, color);
  oval(0.1, 8, 4, "#ffffff");
}

function rice(g, x, y, k) {
  for (const [dx, dy, w, h, from, fill] of [[1, 1.5, 7.6, 4.2, 0, dark(0.16)], [0, -3, 7, 7, 0, C.blue], [0, -3, 7, 4, Math.PI, C.blue], [0, -3.4, 6, 3.4, Math.PI, "#ffffff"], [0, -3.2, 6, 2.6, 0, "#ffffff"]]) {
    g.fillStyle = fill;
    g.beginPath();
    g.ellipse(x + dx * k, y + dy * k, w * k, h * k, 0, from, from + (fill === C.blue || fill === "#ffffff" ? Math.PI : TAU));
    g.fill();
  }
}

export function life(g, p, view, t, epoch) {
  const { seats, size, rx, ry, cx: mid, cy } = p;
  const s = seats[view.seat];
  const u = epoch === null ? -1 : (t - epoch) / 1000;
  const near = (x, reach) => x > s.x - reach && x < s.x + s.width + reach;
  const gone = epoch === null ? 0 : glide(u - p.pack - PACK, 0.6);
  const turn = u > 0 ? turned(p, u) : 0;
  const all = epoch !== null;

  const list = [];
  cast(list, g, p, s, view, t);
  // 人在桌子后面坐着；拿到盒子就绕到前面来
  const walk = all ? glide(u - p.pack - PACK, HOME) : 0;
  const steps = walk > 0 && walk < 1 ? Math.abs(Math.sin(walk * 16)) * 2.4 : 0;
  const cheer = hop(secondsSince(s.called, t) / 0.5 - 0.6, 5) + hop((u - 0.05 - s.i * 0.08) / 0.45, 6) + hop((u - p.pack + 0.3) / 0.45, 5);
  const [px, py] = [s.cx - 9 * s.size * walk, lerp(s.sit, s.rest, walk)];
  const body = [py, () => view.art.person(g, s.tint, px, py - cheer - steps, 0.86 * s.size, pop(u - p.pack - PACK - HOME))];
  if (walk < 0.5 && !s.below) list.push(body);
  act(list);

  // 每点一下，那个人面前长出一角桌子；点齐了整张桌弹一下
  const jolt = u > 0 ? 0.05 * Math.exp(-u * 4.5) * Math.sin(u * 17) : 0;
  const mine = spring(secondsSince(s.called, t) - 0.2) * (1 - gone);
  if (mine > 0.02) {
    const reach = (s.width + GAP) * 0.5 * clamp(mine);
    g.save();
    g.beginPath();
    g.rect(s.cx - reach, s.top - GAP, reach * 2, s.foot - s.top + GAP * 2);
    g.clip();
    board(g, p, mine + jolt, turn);
    g.restore();
  }

  const dishes = [];
  const up = all ? spring(u - 0.15) * (1 - glide(u - p.pack - 0.6, 0.5)) : 0;
  for (const [cx, y] of p.pots.filter(([x]) => near(x, 30 * size))) {
    dishes.push([y - ry * 0.12, () => {
      view.art.model(g, "pot", cx, y, 0.86 * size * up, pop(u - 0.7));
      if (up < 0.9 || u > p.stop) return;
      for (let i = 0; i < 3; i++) {
        const a = (u * 0.7 + i / 3) % 1;
        g.fillStyle = alpha("#ffffff", 0.6 * Math.sin(a * Math.PI) * clamp((p.stop - u) * 2));
        g.beginPath();
        g.arc(cx + (i - 1) * 4 * size, y - (10 + a * 14) * size, (1.6 + a * 2.6) * size, 0, 7);
        g.fill();
      }
    }]);
  }
  // 两道菜中间是米饭，跟着一起转
  for (const q of seats) {
    const a = p.place(q.turn + 0.5 + turn);
    const [x, y] = [mid + Math.sin(a) * (rx - 15 * size), cy + Math.cos(a) * (ry - 6.5 * size)];
    if (up > 0.02 && near(x, 12 * size)) dishes.push([y, () => rice(g, x, y, size * (0.9 + 0.14 * Math.cos(a)) * up)]);
  }
  const box = [s.cx + 11 * s.size, lerp(s.box, s.put, walk)];
  for (const q of seats) {
    const a = p.place(q.turn + turn);
    const [x, y] = [mid + Math.sin(a) * (rx - 15 * size), cy + Math.cos(a) * (ry - 6.5 * size)];
    const born = secondsSince(q.called, t) - 0.35;
    const fly = clamp(born / 0.55);
    const packed = all ? clamp((u - p.pack - 0.35) / 0.55) : 0;
    if (born <= 0 || !q.thing || !near(x, 24 * size)) continue;
    const away = all ? glide(u - p.pack - 0.8, 0.5) : 0;
    const deep = 0.9 + 0.14 * Math.cos(a); // 转到后面就小一点
    dishes.push([y, () => {
      plate(g, x, y, colorOf(q), size * deep * spring(born) * (1 - away));
      if (packed > 0 || (fly < 1 && q === s)) return;
      if (fly >= 1) view.art.thing(g, q.thing, q.tint, x, y + 1, 0.72 * size * deep, pop(born - 0.55));
    }]);
    // 端上桌：从自己那座楼跳到盘子里
    if (q === s && fly < 1) {
      const home = homeOf(s, view);
      dishes.push([900, () => view.art.thing(g, q.thing, q.tint, lerp(home.x, x, fly), lerp(home.y, y + 1, fly) - hop(fly, 18 * size), 0.74 * size, -0.1)]);
    }
    if (packed > 0 && packed < 1 && p.giver(s.i) === q) {
      dishes.push([901, () => view.art.thing(g, q.thing, q.tint, lerp(x, box[0], packed), lerp(y, box[1] - 5, packed) - hop(packed, 20 * size), 0.72 * size * (1 - 0.6 * packed))]);
    }
  }
  act(dishes);

  // 停下来等人拨：转盘两边各一对小箭头
  const hint = all ? snap(u - p.spins[0].at - p.spins[0].long - 0.2) * (1 - glide(u - p.pack + 0.5, 0.4)) : 0;
  if (hint > 0.02 && p.spins.length === 1) {
    g.strokeStyle = "#ffffff";
    g.lineWidth = 2.2 * size;
    g.lineCap = g.lineJoin = "round";
    for (const dir of [-1, 1]) {
      const x = s.cx + dir * 17 * s.size;
      const y = cy + (s.below || p.flat ? 1 : -1) * ry * 0.7 * Math.sqrt(1 - clamp((x - mid) / rx, -0.98, 0.98) ** 2);
      for (const n of [0, 1]) {
        g.beginPath();
        g.moveTo(x + dir * (n * 4 - 1.5) * hint, y - 3 * hint);
        g.lineTo(x + dir * (n * 4 + 1.5) * hint, y);
        g.lineTo(x + dir * (n * 4 - 1.5) * hint, y + 3 * hint);
        g.stroke();
      }
    }
  }

  if (all && u > p.pack) {
    const given = p.giver(s.i);
    const carried = walk > 0 && walk < 1 ? 2 + Math.abs(Math.sin(walk * 16)) * 2 : 0;
    lunchbox(g, box[0], box[1] - carried, given.tint, 0.84 * s.size * spring(u - p.pack), clamp((u - p.pack - 1.05) / 0.22));
    burst(g, box[0], box[1] - 10, u - p.pack - 1.3, 20 * s.size, 14);
  }
  if (walk >= 0.5 || s.below) body[1]();
  if (u > 0 && u < BURST + 0.1) burst(g, s.cx, p.flat ? cy + ry * 0.4 : s.sit, u - 0.05, 34 * s.size, 18);
}

// 停稳了等人拨的那几秒没有东西在动
export const idle = (p, u) => (u > p.stop + 0.6 && u < p.pack - 0.6 ? p.pack - 0.55 : null);
export const still = (p) => p.spins[0].at + p.spins[0].long + 1.5;
export const kept = (p, i) => {
  const { thing, tint } = p.giver(i);
  return [{ kind: "box", icon: thing, tint }];
};
