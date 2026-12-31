import { alpha, C, clamp, dark, lerp, lit, TINTS } from "../clay/colors.js";
import { glow, ground, hop, path, pop, ring, sea } from "../clay/land.js";
import { bit, shower, tasteOf } from "../clay/taste.js";
import { chance } from "../world.js";
import { spring } from "./feel.js";
import { token } from "./five.js";
import { CELL, grid } from "./grid.js";
import { act, cast, furnish, plan } from "./plan.js";

// 一起闯：几块屏拼成一层随机的地图，每人一个小人。规则在后端 rogue.py，这里只管画。
const AFTER = 7; // 结束以后停几秒再来一趟
const STEP = 0.15; // 走一格多少秒
const FLOORS = [
  { land: "#a8e378", trees: ["tree", "bloom"] },
  { land: "#ffe3a6", trees: ["palm"] },
  { land: "#ffd08f", trees: ["autumn", "pine"] },
  { land: "#e4f3ff", trees: ["frost", "pine"] },
  { land: "#a79cf0", trees: ["pine", "bloom"] },
];
export const FOES = {
  blob: { name: "改天", color: "#9b7bea", size: 1 },
  bat: { name: "没空", color: "#ff7b6b", size: 0.78 },
  stone: { name: "算了", color: "#7d86a8", size: 1.12 },
  boss: { name: "明年再说", color: "#5b4fc0", size: 2 },
};
const FONT = "700 3.2px system-ui, 'PingFang SC', sans-serif";

export function world(wall) {
  const p = plan(wall);
  furnish(p, [6 * p.size]);
  const { game } = wall;
  const made = { ...p, ...grid(p, wall), game, rest: game?.over ? (game.over.at - wall.epoch) / 1000 + AFTER : Infinity };
  made.spot = (c, r) => [made.xs[c] ?? made.xs.at(-1) + CELL, made.ys[r] ?? made.ys.at(-1) - CELL];
  return made;
}

// 每块屏上有哪些格子，告诉后端铺地图
export const screens = (p, devices) => devices.map(({ id }, i) => ({ id, cells: [...p.cells.values()].filter((q) => q.seat === i).map(({ c, r }) => [c, r]) }));
// 手指离小人往右、往上几格
export function toward(p, hero, { x, y }) {
  const [hx, hy] = p.spot(hero.c, hero.r);
  return { right: Math.round((x - hx) / CELL), up: Math.round((hy - y) / CELL) };
}

export function back(g, p) {
  const { land } = FLOORS[((p.game?.floor ?? 1) - 1) % FLOORS.length];
  sea(g, p);
  ground(g, [{ shape: path(...p.board), color: land, spots: [] }]);
  g.fillStyle = alpha("#ffffff", 0.2);
  g.beginPath();
  for (const { c, r, x, y } of p.cells.values()) if ((c + r) % 2) g.roundRect(x - CELL * 0.47, y - CELL * 0.47, CELL * 0.94, CELL * 0.94, 2);
  g.fill();
}

const oval = (g, x, y, rx, ry, fill) => {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, 7);
  g.fill();
};

function say(g, x, y, text, k = 1) {
  if (k <= 0.02) return;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.font = FONT;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const wide = text.length * 3.2 + 3.4;
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.roundRect(-wide / 2, -2.7, wide, 5.4, 2.7);
  g.fill();
  g.fillStyle = C.ink;
  g.fillText(text, 0, 0.2);
  g.restore();
}

// 一排小圆点当血
function pips(g, x, y, hp, max, color, wide = 11) {
  const step = Math.min(2.1, wide / max);
  for (let i = 0; i < max; i++) oval(g, x + (i - (max - 1) / 2) * step, y, step * 0.4, step * 0.4, i < hp ? color : dark(0.25));
}

// 怪：一团闷闷的云，要打人之前先鼓起来
function foe(g, one, x, y, t, born) {
  const { color, size, name } = FOES[one.kind];
  const wound = one.wind ? clamp((t - one.wind) / 160) : 0;
  const flash = clamp(1 - (t - one.hurt) / 260) * (t >= one.hurt ? 1 : 0);
  const k = size * born * (1 + wound * (0.24 + 0.05 * Math.sin(t / 45)));
  if (k <= 0.02) return;
  const up = one.kind === "bat" ? 2 + Math.sin(t / 130 + one.id) * 0.8 : Math.abs(Math.sin(t / 420 + one.id)) * 0.7;
  const skin = flash > 0.4 ? "#ffffff" : wound ? lit(color, 0.12) : color;
  oval(g, x, y + 3 * size, 3.7 * k, 1.5 * k, dark(0.2));
  g.save();
  g.translate(x + Math.sin(t / 22) * flash * 0.9, y - up);
  g.scale(k, k);
  if (one.kind === "bat") {
    const flap = Math.sin(t / 60 + one.id) * 1.5;
    for (const side of [-1, 1]) {
      g.fillStyle = lit(skin, -0.2);
      g.beginPath();
      g.moveTo(side * 2, -0.5);
      g.quadraticCurveTo(side * 5, -4 - flap, side * 6.4, -0.6 - flap);
      g.quadraticCurveTo(side * 4.4, 0, side * 2, 1.6);
      g.fill();
    }
  }
  for (const [dx, dy, r] of [[-2.2, 1, 2.2], [2.2, 1, 2.2], [0, -0.7, 3.2]]) oval(g, dx, dy, r, r, lit(skin, -0.16));
  for (const [dx, dy, r] of [[-2.3, 0.7, 2], [2.1, 0.7, 2], [-0.2, -1, 2.9]]) oval(g, dx, dy, r, r, skin);
  for (const side of [-1, 1]) {
    oval(g, side * 1.3, -0.9, 0.85, wound ? 1.05 : 0.8, "#ffffff");
    oval(g, side * 1.2, -0.7, 0.42, 0.48, C.ink);
  }
  g.strokeStyle = C.ink;
  g.lineWidth = 0.5;
  g.lineCap = "round";
  g.beginPath();
  if (wound) g.arc(0, 1.2, 0.7, 0, 7);
  else g.arc(0, 2, 0.8, Math.PI * 1.15, Math.PI * 1.85);
  g.stroke();
  g.restore();
  if (one.max > 1) pips(g, x, y + 4.4 * size, one.hp, one.max, "#ff5f7a", 11 * size);
  if (wound) {
    g.fillStyle = "#ff3b5c";
    g.beginPath();
    g.roundRect(x - 0.7, y - 10.4 * size, 1.4, 3.6, 0.7);
    g.fill();
    oval(g, x, y - 5.7 * size, 0.8, 0.8, "#ff3b5c");
  }
  return name;
}

export function life(g, p, view, t, epoch) {
  if (epoch === null || !p.game || p.game.phase === "map") {
    const list = [];
    if (epoch === null || !p.game) cast(list, g, p, p.seats[view.seat], view, t);
    return act(list);
  }
  const { game, seed, spot } = p;
  const me = view.device;
  const list = [];
  const since = (at) => (view.quiet ? 99 : (t - at) / 1000);
  const age = since(game.born);
  const place = FLOORS[(game.floor - 1) % FLOORS.length];
  // 走着的在两格之间，打人的往前顶一下
  const pose = (one) => {
    const [[x0, y0], [x1, y1]] = [spot(...one.from), spot(one.c, one.r)];
    const q = clamp(since(one.at) / STEP);
    let [x, y] = [lerp(x0, x1, q), lerp(y0, y1, q)];
    const up = x0 !== x1 || y0 !== y1 ? hop(q, 3) : 0;
    const bump = one.hit ? Math.sin(clamp(since(one.hit.at) / 0.2) * Math.PI) * 0.45 : 0;
    if (bump) {
      const [hx, hy] = spot(one.hit.c, one.hit.r);
      const far = Math.max(1, Math.hypot(hx - x1, hy - y1) / CELL);
      [x, y] = [x + ((hx - x1) / far) * bump, y + ((hy - y1) / far) * bump];
    }
    return [x, y, up];
  };

  for (const [c, r] of game.rocks) {
    const [x, y] = spot(c, r);
    const n = c * 31 + r;
    const k = spring(age - chance(seed, n) * 0.35);
    list.push([y, () => view.art.model(g, place.trees[Math.floor(chance(seed, n + game.floor) * place.trees.length)], x, y + 2.4, 0.62 * k)]);
  }
  for (const [c, r] of game.hearts) {
    const [x, y] = spot(c, r);
    list.push([y, () => {
      oval(g, x, y + 3, 2.4, 1, dark(0.18));
      bit(g, "heart", 0, x, y - 0.6 + Math.sin(t / 300 + c) * 0.8, 1.35 * spring(age - 0.4), 1, 0);
    }]);
  }
  if (game.door) {
    const [x, y] = spot(game.door.c, game.door.r);
    const u = since(game.door.at);
    if (u > 0) {
      const down = 1 - spring(u * 0.8);
      const pulse = 0.5 + 0.5 * Math.sin(t / 240);
      glow(g, x, y, 15 + pulse * 3, C.hot, 0.9);
      ring(g, x, y, u % 1.6, 18);
      list.push([y + 2, () => view.art.model(g, "balloon", x, y + 3 - down * 60 - (view.quiet ? 0 : Math.sin(t / 380) * 1.2), 1.05)]);
    }
  }
  for (const one of game.foes) {
    const [x, y, up] = pose(one);
    list.push([y, () => {
      const name = foe(g, one, x, y - up, t, spring(since(one.at) + (one.ticks ? 9 : 0) - 0.1));
      const talk = one.kind === "boss" ? 1 : clamp((age - 0.4) * 5) * clamp((3.4 - age) * 5);
      if (name && !one.wind) say(g, x, y - up - 7.4 * FOES[one.kind].size, name, talk);
    }]);
  }
  for (const one of game.heroes) {
    const [x, y, up] = pose(one);
    const mine = one.id === me;
    const u = since(one.hurt);
    const shake = u > 0 && u < 0.35 ? Math.sin(t / 18) * (0.35 - u) * 5 : 0;
    const color = TINTS[one.tint % TINTS.length];
    g.strokeStyle = mine ? "#ffffff" : alpha(color, 0.8);
    g.lineWidth = mine ? 1 : 0.7;
    g.beginPath();
    g.ellipse(x, y + 2.6, 4.6 + (mine ? Math.sin(t / 260) * 0.4 : 0), 2.4, 0, 0, 7);
    g.stroke();
    list.push([y + 0.1, () => {
      if (one.down) {
        g.save();
        g.globalAlpha = 0.65;
        g.translate(x, y + 2);
        g.rotate(-Math.PI / 2);
        view.art.person(g, one.tint, 0, 2, 0.62, 0);
        g.restore();
        say(g, x, y - 5, "拉我", 0.9 + Math.sin(t / 200) * 0.08);
        return;
      }
      view.art.person(g, one.tint, x + shake, y + 3 - up, 0.66, pop(since(one.at) - STEP) * 0.5);
      token(g, x + 3.7 + shake, y - 0.4 - up, 0.52, 0, one, view.images);
      if (one.shield) {
        g.strokeStyle = alpha("#8fe6ff", 0.75 + 0.2 * Math.sin(t / 200));
        g.lineWidth = 0.7;
        g.beginPath();
        g.ellipse(x, y - 2.6 - up, 5.2, 6.8, 0, 0, 7);
        g.stroke();
      }
      pips(g, x, y - 10.6 - up, one.hp, one.max, "#ff5f7a");
      if (u > 0 && u < 0.3) glow(g, x, y - 2, 9, "#ff3b5c", 0.8 * (1 - u / 0.3));
      if (mine) {
        const [ay, k] = [y - 14.4 - up + Math.sin(t / 220) * 0.8, 1.7];
        g.fillStyle = "#ffffff";
        g.beginPath();
        g.moveTo(x - k, ay);
        g.lineTo(x + k, ay);
        g.lineTo(x, ay + k * 1.2);
        g.fill();
      }
    }]);
  }
  act(list);

  const tasteFor = (tint) => {
    const one = game.heroes.find((h) => h.tint === tint);
    return tasteOf(one?.thing, tint ?? 0);
  };
  for (const { kind, c, r, at, tint } of game.fx) {
    const [x, y] = spot(c, r);
    const u = since(at);
    if (kind === "heart" || kind === "up") shower(g, [{ bit: "heart" }], x, y - 3, u, 17, 9);
    else if (kind === "down") shower(g, [{ bit: "cloud" }], x, y, u, 14, 6);
    else {
      shower(g, [tasteFor(tint)], x, y, u, kind === "boss" ? 60 : 20, kind === "boss" ? 34 : 11);
      ring(g, x, y, u, kind === "boss" ? 50 : 14);
    }
  }
  if (game.over?.won) {
    const tastes = game.heroes.map((h) => tasteOf(h.thing, h.tint));
    for (const s of p.seats) for (const k of [0, 1, 2, 3]) shower(g, tastes, s.cx, s.cy, since(game.over.at) - 0.2 - k * 1.3, Math.max(s.width, 60), 28);
  }
}

export const still = () => 0;
export const kept = (p, i) => p.seats.filter((s) => s.i !== i && s.thing).map((s) => ({ kind: "flag", icon: s.thing, tint: s.tint }));
