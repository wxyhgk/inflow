import { iconImage } from "../../frontend/src/icons/art.js";
import { studio } from "../../frontend/src/wall/clay/studio.js";
import * as heart from "../../frontend/src/wall/shows/heart.js";
import { aim } from "../../frontend/src/wall/shows/plan.js";
import * as ring from "../../frontend/src/wall/shows/ring.js";
import * as table from "../../frontend/src/wall/shows/table.js";
import * as train from "../../frontend/src/wall/shows/train.js";
import * as walk from "../../frontend/src/wall/shows/walk.js";
import { theme } from "./planets.js";

// 拼屏：产品里的五种玩法，画进四块屏。1e6 是开始的时刻（毫秒）。
const KIND = {
  mac: { width: 1440, height: 900, mm: 0.2, lift: 0 },
  pad: { width: 1180, height: 820, mm: 0.193, lift: 10 },
  one: { width: 390, height: 844, mm: 0.16, lift: 20 },
  two: { width: 390, height: 844, mm: 0.16, lift: 20 },
};
const PEOPLE = { mac: [1, "camp"], pad: [3, "swim"], one: [0, "birthday"], two: [2, "music"] };
const OWN = { mac: ["camp", "hike", "read", "city", "cook"], pad: ["swim", "sea", "love", "home", "photo"], one: ["birthday", "pet", "home"], two: ["music", "paint", "plant"] };
const SHOWS = { walk, heart, table, ring, train };
const START = 1e6;
const DENSE = 3.4;

export async function wall(show, ids) {
  const images = new Map();
  for (const key of new Set(ids.flatMap((id) => [...OWN[id], PEOPLE[id][1]]))) images.set(key, await iconImage(key, theme));
  const art = studio(DENSE, images);
  const devices = ids.map((id, i) => ({ id, ...KIND[id], tint: PEOPLE[id][0], thing: PEOPLE[id][1], called: START - 1300 + i * 120 }));
  const p = SHOWS[show].world({ seed: 5, epoch: START, lamps: ids.flatMap((id) => OWN[id]), spins: [], arranging: false, devices });
  // 长画面按屏幕的像素画，别的按毫米画
  const flat = show === "walk";
  if (flat) Object.assign(p, { high: Math.max(...p.seats.map((s) => s.lift + s.height)), deep: 0 });
  const boxes = p.seats.map((s) => (flat ? { left: s.x, wide: s.width, top: p.high - s.lift - s.height, tall: s.height } : { left: s.cx - s.width / 2, wide: s.width, top: s.top, tall: s.foot - s.top }));
  const ready = (g, i, tall) => (flat ? g.setTransform(DENSE * p.seats[i].mm, 0, 0, DENSE * p.seats[i].mm, 0, 0) : aim(g, p.seats[i], DENSE, tall));
  const views = ids.map((id, seat) => ({ seat, w: KIND[id].width, h: KIND[id].height, ripple: null, images, quiet: false, own: OWN[id].map((icon, n) => ({ id: n, icon })), picked: 0, since: START - 2600, art }));
  const backs = boxes.map(({ wide, tall }, i) => {
    const c = new OffscreenCanvas(Math.round(wide * DENSE), Math.round(tall * DENSE));
    const g = c.getContext("2d");
    ready(g, i, c.height);
    SHOWS[show].back(g, p, views[i]);
    return c;
  });
  const fronts = backs.map((b) => new OffscreenCanvas(b.width, b.height));
  return {
    ids, p,
    // u：开始后多少秒（可以是负的）
    paint(id, u) {
      const i = ids.indexOf(id);
      const c = fronts[i];
      const g = c.getContext("2d");
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(backs[i], 0, 0);
      ready(g, i, c.height);
      SHOWS[show].life(g, p, views[i], START + u * 1000, START);
      return c;
    },
    // 每块屏在画面上的位置：中心和大小（像素）
    place(id, cx, cy, wide) {
      const i = ids.indexOf(id);
      const { left, top, wide: w, tall: h } = boxes[i];
      const k = wide / p.width;
      const mid = (Math.min(...boxes.map((b) => b.top)) + Math.max(...boxes.map((b) => b.top + b.tall))) / 2;
      return { x: cx + (left + w / 2 - p.width / 2) * k, y: cy + (top + h / 2 - mid) * k, w: w * k, h: h * k };
    },
  };
}
