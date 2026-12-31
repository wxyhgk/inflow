import { alpha, C, clamp, dark, lerp, lit } from "../clay/colors.js";
import { glow, ground, hop, pop, sea } from "../clay/land.js";
import { flag } from "../clay/studio.js";
import { shower } from "../clay/taste.js";
import { GAP } from "../world.js";
import { glide, SETTLED, snap, spring } from "./feel.js";
import { act, air, cast, colorOf, furnish, homeOf, meadows, person, plan, secondsSince, shelfSpots, strip, track } from "./plan.js";

// 火车串门：第一圈每人的那座楼跳上车，第二圈送到别人家。左右相邻的边框上有山洞，上下相邻的有桥。
const STEPS = 1400;
const LEAP = 0.55; // 从车上跳到地上要多久

// 火车头走到 s 毫米时有多快：到站前慢下来，出站后冲出去。先按路程算出每一段要多久，再反过来查。
function timetable(p, car) {
  const { seats } = p;
  const train = car * (seats.length + 1);
  const lap = p.track.long + train + 10;
  const end = lap * 2;
  const stops = seats.flatMap((s, i) => {
    const goal = (k) => s.at + car * (k + 1);
    const others = seats.map((_, k) => k).filter((k) => k !== i);
    return [[goal(i), goal(i)], ...(others.length ? [[lap + goal(Math.min(...others)), lap + goal(Math.max(...others))]] : [])];
  });
  const speed = (s) => {
    const slow = Math.max(...stops.map(([a, b]) => Math.exp(-((Math.max(a - s, 0, s - b) / (car * 1.15)) ** 2))));
    const ends = Math.min(1, 0.12 + s / (car * 3), 0.1 + (end - s) / (car * 2));
    return (1 - 0.76 * slow) * ends;
  };
  const at = [0];
  for (let i = 1; i <= STEPS; i++) at.push(at[i - 1] + end / STEPS / speed(((i - 0.5) / STEPS) * end));
  const long = clamp(5.5 + seats.length * 2.1, 8, 18);
  const rate = long / at[STEPS];
  const when = (s) => {
    const f = clamp(s / end) * STEPS;
    const i = Math.min(STEPS - 1, Math.floor(f));
    return lerp(at[i], at[i + 1], f - i) * rate;
  };
  const head = (t) => {
    if (t <= 0) return 0;
    if (t >= long) return end;
    let [a, b] = [0, STEPS];
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (at[m] * rate <= t) a = m;
      else b = m;
    }
    return ((a + (t - at[a] * rate) / ((at[b] - at[a]) * rate)) / STEPS) * end;
  };
  return { lap, long, head, when, train };
}

export function world(wall) {
  const p = plan(wall);
  p.track = track(p);
  p.seats.forEach((s, i) => Object.assign(s, { at: p.track.stops[i], stop: p.track.at(p.track.stops[i]), from: p.track.edges[i], to: p.track.edges[i + 1], split: Math.abs(p.track.at(p.track.edges[i] + 1).dy) > 0.5 }));
  furnish(p, 15 * p.size);
  const car = 16.5 * p.size;
  const line = timetable(p, car);
  const spots = p.seats.map((s) => shelfSpots(p, s, p.seats.length - 1));
  p.seats.forEach((s, k) => {
    s.loaded = line.when(s.at + car * (k + 1));
    s.gifts = p.seats.filter((q) => q !== s).map((q, n) => ({ from: q, to: spots[k][n], at: line.when(line.lap + s.at + car * (q.i + 1)) }));
  });
  for (const s of p.seats) s.empty = Math.max(0, ...p.seats.flatMap((q) => q.gifts.filter((x) => x.from === s).map((x) => x.at)));
  // 上下相邻的缝上不放山洞，车从桥上直接开过去
  const hills = p.track.edges.map((at, i) => ({ ...p.track.at(at), beside: [p.seats[i - 1], p.seats[i]] })).filter(({ dx, dy }) => Math.abs(dx) > Math.abs(dy));
  return { ...p, car, line, hills, land: strip(p), rest: line.long + 1 + SETTLED };
}

export function back(g, p) {
  sea(g, p);
  ground(g, [{ shape: p.land.shape, color: C.grass, spots: meadows(p) }]);
}

// way：往左右开看得到侧面，往上下开看得到车头或车尾
function wagon(g, x, y, size, color, engine, roll, lean, [across, along]) {
  g.save();
  g.translate(x, y);
  g.scale(across < 0 ? -size : size, size);
  g.fillStyle = dark(0.18);
  g.beginPath();
  g.ellipse(1, 0.8, 8.4, 1.9, 0, 0, 7);
  g.fill();
  const box = (bx, by, w, h, r, c) => {
    const f = g.createLinearGradient(0, by, 0, by + h);
    f.addColorStop(0, lit(c, 0.25));
    f.addColorStop(1, lit(c, -0.12));
    g.fillStyle = f;
    g.beginPath();
    g.roundRect(bx, by, w, h, r);
    g.fill();
  };
  if (along) {
    for (const wx of [-4.6, 4.6]) {
      g.fillStyle = C.ink;
      g.beginPath();
      g.roundRect(wx - 1.1, -4, 2.2, 4.2, 1);
      g.fill();
    }
    box(-6, engine ? -14 : -8, 12, engine ? 12 : 6, 2.6, color);
    if (engine) {
      box(-1.6, -18, 3.2, 5, 1, C.gold);
      g.fillStyle = "#d9f2ff";
      g.beginPath();
      g.roundRect(-4, -12, 8, 4, 1.4);
      g.fill();
      if (along > 0) {
        g.fillStyle = C.hot;
        g.beginPath();
        g.arc(0, -5, 1.6, 0, 7);
        g.fill();
      }
    }
    g.restore();
    return;
  }
  g.save();
  g.transform(1, 0, -lean, 1, 0, 0); // 加速时往后仰，刹车时往前倾
  if (engine) {
    box(-7.5, -10, 15, 7.4, 3, color);
    box(-8, -15.4, 7, 12, 2, color);
    box(2.6, -14.4, 3, 5, 1, C.gold);
    g.fillStyle = "#d9f2ff";
    g.beginPath();
    g.roundRect(-6.4, -13.4, 3.8, 4, 1);
    g.fill();
    g.fillStyle = C.hot;
    g.beginPath();
    g.arc(7.4, -7, 1.5, 0, 7);
    g.fill();
  } else {
    box(-7.2, -7.4, 14.4, 4.8, 1.6, color);
    g.fillStyle = lit(color, -0.3);
    g.fillRect(-9.2, -4.2, 2.4, 1.2);
  }
  g.restore();
  for (const wx of [-4.4, 4.4]) {
    g.fillStyle = C.ink;
    g.beginPath();
    g.arc(wx, -1.8, 2.3, 0, 7);
    g.fill();
    g.strokeStyle = C.hot;
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(wx - Math.cos(roll) * 1.4, -1.8 - Math.sin(roll) * 1.4);
    g.lineTo(wx + Math.cos(roll) * 1.4, -1.8 + Math.sin(roll) * 1.4);
    g.stroke();
  }
  g.restore();
}

// 山洞骑在边框上，两边各露出一个洞口
function hill(g, x, y, half, size, k, front) {
  if (k <= 0.02) return;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  const tall = 29 * size;
  if (front) {
    g.fillStyle = dark(0.16);
    g.beginPath();
    g.ellipse(0, 0, half + 4, 3.4, 0, 0, 7);
    g.fill();
    const f = g.createLinearGradient(0, -tall, 0, 0);
    f.addColorStop(0, "#8be08a");
    f.addColorStop(1, "#37b07a");
    g.fillStyle = f;
    g.beginPath();
    g.moveTo(-half, 0);
    g.bezierCurveTo(-half - 1, -tall * 0.78, -half * 0.55, -tall, 0, -tall);
    g.bezierCurveTo(half * 0.55, -tall, half + 1, -tall * 0.78, half, 0);
    g.fill();
  }
  for (const dir of [-1, 1]) {
    g.save();
    g.translate(dir * half, 0);
    g.scale(dir, 1);
    if (front) {
      g.fillStyle = "#24305e";
      g.beginPath();
      g.ellipse(0, 0, 3.4 * size, 19 * size, 0, Math.PI, Math.PI * 1.5);
      g.lineTo(0, 0);
      g.fill();
      g.strokeStyle = C.white;
      g.lineWidth = 2.2 * size;
      g.beginPath();
      g.ellipse(0, 0, 3.4 * size, 19 * size, 0, Math.PI, Math.PI * 2);
      g.stroke();
    } else {
      g.fillStyle = "#24305e";
      g.beginPath();
      g.ellipse(0, 0, 3.4 * size, 19 * size, 0, Math.PI, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  g.restore();
}

export function life(g, p, view, t, epoch) {
  const { seats, size, car, line, hills } = p;
  const s = seats[view.seat];
  const u = epoch === null ? -1 : (t - epoch) / 1000;
  const gone = epoch === null ? 0 : snap(u - line.long - 0.3);
  const near = (x, reach) => x > s.x - reach && x < s.x + s.width + reach;
  const RAIL = 6 * size;

  // 点到谁，谁那一段铁轨就一根根铺开
  for (const q of seats) {
    const since = secondsSince(q.called, t) - 0.25;
    if (!near(q.cx, q.width / 2) || since < 0) continue;
    const { from, to } = q;
    const ties = Math.round((to - from) / (4.4 * size));
    for (let k = 0; k <= ties; k++) {
      const up = spring(since - Math.abs(k / ties - 0.5) * 0.9) * (1 - gone);
      if (up <= 0.02) continue;
      const spot = p.track.at(lerp(from, to, k / ties));
      g.save();
      g.translate(spot.x, spot.y + RAIL);
      g.rotate(Math.atan2(spot.dy, spot.dx));
      g.fillStyle = "#c98a5a";
      g.beginPath();
      g.roundRect(-1.2 * size * up, -3 * size * up, 2.4 * size * up, 6 * size * up, 0.8);
      g.fill();
      g.restore();
    }
    const reach = glide(since, 0.7) * (1 - gone);
    if (reach > 0.01) {
      const [a, b] = [lerp(q.at, from, reach), lerp(q.at, to, reach)];
      const steps = Math.ceil((b - a) / 4);
      const dots = Array.from({ length: steps + 1 }, (_, i) => p.track.at(lerp(a, b, i / steps)));
      g.lineCap = g.lineJoin = "round";
      g.lineWidth = 1.1 * size;
      for (const off of [-1.6 * size, 1.6 * size]) {
        g.strokeStyle = off > 0 ? "#7c8bb5" : "#a4b0d2";
        g.beginPath();
        dots.forEach(({ x, y, dx, dy }, i) => g[i ? "lineTo" : "moveTo"](x - dy * off, y + RAIL + dx * off));
        g.stroke();
      }
    }
  }

  const half = GAP / 2 + 9 * size;
  const mouth = RAIL + 3.4 * size;
  const holes = hills.map(({ x, y, beside }) => {
    const called = beside.filter((q) => q?.called).map((q) => q.called);
    return { x, y: y + mouth, k: called.length ? spring(secondsSince(Math.min(...called), t) - 0.35) * (1 - gone) : 0 };
  }).filter(({ x }) => near(x, half + 12));

  const list = [];
  cast(list, g, p, s, view, t);
  const jumps = s.gifts.reduce((sum, { at }) => sum + hop((u - at - 0.45) / 0.45, 6), hop((u - s.loaded) / 0.5, 6));
  const cheer = hop(secondsSince(s.called, t) / 0.5 - 0.6, 5);
  const stand = s.mid + s.down * 0.52;
  list.push([stand, () => person(g, p, view, s, s.cx + (Math.abs(p.track.at(s.to - 1).dy) > 0.5 ? 10 * s.size : 0), stand - jumps - cheer, 0.86 * s.size, pop(Math.min(...s.gifts.map(({ at }) => (u > at + 0.9 ? u - at - 0.9 : 9)), 9)), t, u)]);
  for (const { from, to: [x, y], at } of s.gifts) {
    const since = u - at;
    if (since >= LEAP) {
      list.push([y, () => {
        glow(g, x, y - 5 * s.size, 17 * s.size * clamp(spring(since - LEAP)), C.hot, 0.7);
        view.art.thing(g, from.thing, from.tint, x, y, 0.7 * s.size, pop(since - LEAP));
        flag(g, x + 7.4 * s.size, y + 1, from.tint, spring(since - LEAP - 0.25) * s.size);
      }]);
    }
  }
  act(list.filter(([y]) => y <= s.mid + RAIL));

  // 车只在山洞外面看得见
  holes.forEach(({ x, y, k }) => hill(g, x, y, half, size, k, false));
  if (u > 0 && u < line.long) {
    const spot = line.head(u);
    const pace = (at) => (line.head(at + 0.04) - line.head(at - 0.04)) / 0.08 / (car * 8);
    const push = (pace(u + 0.09) - pace(u - 0.09)) * 0.9;
    g.save();
    g.beginPath();
    g.rect(-200, p.high - 60, p.width + 400, p.deep - p.high + 120);
    for (const { x, y } of hills) g.rect(x - half, y - 45 * size, half * 2, 70 * size);
    g.clip("evenodd");
    const cars = [];
    for (let k = seats.length; k >= 0; k--) {
      const pull = car * k * (1 + clamp(push, -0.4, 0.4) * 0.12); // 起步时车钩拉开，刹车时挤在一起
      for (const lap of [0, 1]) {
        const at = spot - pull - lap * line.lap;
        if (spot - car * k < 0 || at > p.track.long + half) continue;
        const { x, dx, dy, ...on } = p.track.at(at);
        if (!near(x, car)) continue;
        const way = Math.abs(dy) > Math.abs(dx) ? [0, Math.sign(dy)] : [Math.sign(dx), 0];
        const y = on.y + RAIL + 1.7 * size - Math.abs(Math.sin(spot * 0.13 + k)) * 0.6 * clamp(pace(u), 0.2, 1);
        cars.push([y, () => {
        if (k === 0) {
          for (let c = 0; c < 4; c++) {
            const a = (u * 1.7 + c / 4) % 1;
            g.fillStyle = alpha("#ffffff", 0.85 * (1 - a));
            g.beginPath();
            g.arc(x + (way[0] * 4 - way[0] * a * (6 + 18 * clamp(pace(u)))) * size, y - (16 + a * 10) * size, (1.8 + a * 3.4) * size, 0, 7);
            g.fill();
          }
          wagon(g, x, y, size, C.pink, true, spot * 0.4, push, way);
          return;
        }
        const q = seats[k - 1];
        if (u >= q.loaded && u < q.empty) view.art.thing(g, q.thing, q.tint, x, y - 5.6 * size, 0.66 * size, pop(u - q.loaded) - push * 0.16);
        wagon(g, x, y, size, colorOf(q), false, spot * 0.4, push, way);
        }]);
      }
    }
    act(cars);
    g.restore();
  }

  // 装车只有本人的屏看得到是从哪座楼来的
  const load = (u - s.loaded + 0.42) / 0.42;
  if (load > 0 && load < 1 && s.thing) {
    const home = homeOf(s, view);
    view.art.thing(g, s.thing, s.tint, lerp(home.x, s.stop.x, load), lerp(home.y, s.stop.y + RAIL - 4 * size, load) - hop(load, 15 * size), 0.72 * size, -0.1);
  }
  holes.forEach(({ x, y, k }) => hill(g, x, y, half, size, k, true));
  act(list.filter(([y]) => y > s.mid + RAIL));
  air(g, p, view, t);
  for (const { from, to: [x, y], at } of s.gifts) {
    const e = (u - at) / LEAP;
    if (e > 0 && e < 1) view.art.thing(g, from.thing, from.tint, lerp(s.stop.x, x, e), lerp(s.stop.y + RAIL - 4 * size, y, e) - hop(e, 17 * size), 0.7 * size, -0.12);
    if (e > 1) shower(g, [from.taste], x, y, u - at - LEAP, 28 * size, 14);
  }
}

export const still = (p) => p.line.when(p.line.lap + p.seats.at(-1).at);
export const kept = (p, i) => p.seats[i].gifts.map(({ from }) => ({ kind: "flag", icon: from.thing, tint: from.tint }));
