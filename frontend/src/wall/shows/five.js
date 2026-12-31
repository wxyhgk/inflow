import { alpha, C, clamp, dark, lit, mix, TINTS } from "../clay/colors.js";
import { ground, hop, path, pop, ring, sea } from "../clay/land.js";
import { shower, tasteOf } from "../clay/taste.js";
import { spring } from "./feel.js";
import { CELL, grid } from "./grid.js";
import { act, cast, furnish, plan } from "./plan.js";

// 五子棋：一张棋盘横跨所有屏，格子隔着边框也接着数。每人的棋子是自己带来的那件事。
// 规则在后端 five.py：格子只有编号 (c, r)，这里算它在哪块屏上。
const AFTER = 6; // 赢了以后庆祝几秒再开下一局
const WOOD = "#ffd89b";

export function world(wall) {
  const p = plan(wall);
  furnish(p, [6 * p.size]); // 还在挑棋子的时候，自己的楼站在棋盘上
  const { game } = wall;
  return { ...p, ...grid(p, wall), game, rest: game?.won ? (game.won.at - wall.epoch) / 1000 + AFTER : Infinity };
}

// 点在 (x, y)：离哪个空格最近。太偏或者有子了就不算
export function touch(p, { x, y }, seat) {
  if (!p.game || p.game.won) return null;
  const near = [...p.cells.values()].filter((q) => q.seat === seat).map((q) => ({ ...q, far: Math.hypot(q.x - x, q.y - y) })).sort((a, b) => a.far - b.far)[0];
  if (!near || near.far > CELL * 0.72 || p.game.stones.some((s) => s.c === near.c && s.r === near.r)) return null;
  return { c: near.c, r: near.r, n: p.game.stones.length };
}

export function back(g, p) {
  sea(g, p);
  const spots = p.seats.map((s) => [s.cx, s.cy, Math.max(s.width, s.foot - s.top) * 0.6, mix(WOOD, s.taste.ground[0], 0.5)]);
  ground(g, [{ shape: path(...p.board), color: WOOD, spots }]);
  g.lineCap = "round";
  g.lineWidth = 0.55;
  g.strokeStyle = alpha("#9a6236", 0.75);
  g.beginPath();
  for (const { c, r, x, y } of p.cells.values()) {
    for (const next of [p.cells.get(`${c + 1} ${r}`), p.cells.get(`${c} ${r + 1}`)]) {
      if (!next) continue;
      g.moveTo(x, y);
      g.lineTo(next.x, next.y);
    }
  }
  g.stroke();
}

export function token(g, x, y, k, squash, { tint, thing }, images) {
  if (k <= 0.02) return;
  const color = TINTS[tint % TINTS.length];
  const R = CELL * 0.46 * k;
  const disc = (dy, r, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(0, dy, r, 0, 7);
    g.fill();
  };
  g.save();
  g.translate(x, y);
  g.scale(1 + squash * 0.5, 1 - squash);
  disc(R * 0.3, R, dark(0.22));
  disc(R * 0.14, R, lit(color, -0.35));
  disc(0, R, color);
  disc(0, R * 0.76, C.white);
  const image = images.get(thing);
  if (image) g.drawImage(image, -R * 0.72, -R * 0.72, R * 1.44, R * 1.44);
  g.restore();
}

export function life(g, p, view, t, epoch) {
  if (epoch === null || !p.game) {
    const list = [];
    cast(list, g, p, p.seats[view.seat], view, t);
    return act(list);
  }
  const { stones, sides, won } = p.game;
  const since = (at) => (view.quiet ? 99 : (t - at) / 1000);
  const line = new Map(won?.cells.map(([c, r], i) => [`${c} ${r}`, i]));
  const ends = won && [won.cells[0], won.cells.at(-1)].map(([c, r]) => p.cells.get(`${c} ${r}`));
  const cheer = won ? since(won.at) - 0.45 : -1;
  if (cheer > 0 && ends.every(Boolean)) {
    const q = clamp(spring(cheer));
    const [a, b] = ends;
    for (const [wide, color] of [[CELL * 1.25, alpha("#ffffff", 0.75)], [CELL * 1.05, C.hot]]) {
      g.strokeStyle = color;
      g.lineCap = "round";
      g.lineWidth = wide * q;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q);
      g.stroke();
    }
  }
  const late = [];
  stones.forEach(({ c, r, at }, n) => {
    const cell = p.cells.get(`${c} ${r}`);
    const u = since(at);
    if (!cell || u <= 0) return;
    const side = sides[n % sides.length];
    const place = line.get(`${c} ${r}`);
    const wave = place === undefined || cheer <= 0 || view.quiet ? 0 : hop(((cheer * 1.4 - place * 0.14) % 1.5) / 0.5, 5);
    const drop = 7 * (1 - clamp(u / 0.18));
    const draw = () => {
      token(g, cell.x, cell.y - drop - wave, clamp(u / 0.1) * (1 + 0.35 * Math.max(0, 1 - u / 0.18)), pop(u - 0.18), side, view.images);
      if (n !== stones.length - 1 || won) return;
      ring(g, cell.x, cell.y, u - 0.18, 15);
      shower(g, [tasteOf(side.thing, side.tint)], cell.x, cell.y, u - 0.18, 17, 9);
      // 刚下的这一颗一直亮着，看得出对方下在哪儿
      g.strokeStyle = alpha("#ffffff", 0.55 + 0.4 * (view.quiet ? 1 : Math.sin(t / 260)));
      g.lineWidth = 0.9;
      g.beginPath();
      g.arc(cell.x, cell.y, CELL * 0.54, 0, 7);
      g.stroke();
    };
    if (place === undefined && n !== stones.length - 1) draw();
    else late.push(draw);
  });
  for (const draw of late) draw();
  if (won) {
    const side = sides[won.side];
    const tastes = [tasteOf(side.thing, side.tint)];
    won.cells.forEach(([c, r], i) => {
      const cell = p.cells.get(`${c} ${r}`);
      if (cell) shower(g, tastes, cell.x, cell.y, cheer - 0.2 - i * 0.12, 34, 14);
    });
    for (const s of p.seats) for (const k of [0, 1, 2]) shower(g, tastes, s.cx, s.cy, cheer - 0.9 - k * 1.3, Math.max(s.width, 60), 26);
  }
}

export const still = () => 0;
// 分开以后，留下一起下过棋的人的那一件
export const kept = (p, i) => p.seats.filter((s) => s.i !== i && s.thing).map((s) => ({ kind: "flag", icon: s.thing, tint: s.tint }));
