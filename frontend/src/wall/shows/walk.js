import { lampsIn, paintBackdrop, paintLife } from "../scene.js";
import { ground, layout, SPEED } from "../world.js";

// 长画面：一个提灯的小人从第一块屏走到最后一块，一直在走。
// 一排时从左走到右。有上下时，上面几块是浮在空中的山坡，走到边上抓着气球飘到下一块，接着往回走。
const LEAD = 30; // 和 world.js 里的一样：从屏幕外面走进来

export function world({ devices, lamps, seed }) {
  const { slots, width } = layout(devices);
  const flat = slots.every((s) => s.row === slots[0].row);
  const shared = { seats: slots, width, seed, rest: Infinity };
  if (flat) return { ...shared, lamps: lampsIn(lamps, width, seed) };

  // 左右连着的几块是同一层
  const floors = [];
  for (const start of slots) {
    if (slots.some((s) => s.row === start.row && s.col === start.col - 1)) continue;
    const on = [start];
    for (let next; (next = slots.find((s) => s.row === start.row && s.col === on.at(-1).col + 1)); ) on.push(next);
    const base = Math.max(...on.map((s) => s.lift - s.own));
    floors.push({ on, from: on[0].x, to: on.at(-1).x + on.at(-1).width, base: base > 1 ? base : 0 });
  }
  const floorOf = (slot) => floors.find(({ on }) => on.includes(slot));
  const way = route(slots, floorOf, width, seed);
  const tall = Math.max(...slots.map((s) => s.lift + s.height));
  const all = floors.reduce((sum, f) => sum + f.to - f.from, 0);
  let given = 0;
  const hung = floors.flatMap((floor, i) => {
    const share = Math.max(1, Math.round((lamps.length * (floor.to - floor.from)) / all));
    const mine = lamps.slice(given, (given += share));
    return lampsIn(mine.length ? mine : lamps.slice(-1), floor.to - floor.from, seed + i).map((lamp) => {
      const x = floor.from + lamp.x;
      const y = floor.base + ground(x, width, seed) + Math.min(lamp.y - ground(lamp.x, floor.to - floor.from, seed + i), Math.max(24, floor.on[0].height * 0.5));
      return { ...lamp, x, y, at: way.past(floor, x) };
    });
  });
  const [first, last] = [slots[0], slots.at(-1)];
  return {
    ...shared, lamps: hung, way, tall, floors: floors.filter((f) => f.base),
    sun: [first.x + first.width * 0.2, first.lift + first.height * 0.72], moon: [last.x + last.width * 0.82, last.lift + last.height * 0.78],
  };
}

// 把要走的路拆成一段段：在一层上走，或者从一层飘到另一层
function route(slots, floorOf, width, seed) {
  const height = (floor, x) => floor.base + ground(x, width, seed);
  const legs = [];
  let here = floorOf(slots[0]);
  // 从离下一块远的那一头进来
  let x = here.on.length > 1 && here.on.at(-1) === slots[0] ? here.to + LEAD : here.from - LEAD;
  const walkTo = (to) => {
    legs.push({ floor: here, a: x, b: to, long: Math.abs(to - x) });
    x = to;
  };
  slots.slice(1).forEach((next, i) => {
    const slot = slots[i];
    const there = floorOf(next);
    if (there === here) return;
    // 两块屏上下都看得到的那一段里，挑离现在远的一头飘过去
    const [a, b] = [Math.max(slot.x, next.x), Math.min(slot.x + slot.width, next.x + next.width)];
    const [middle, half] = b - a > 20 ? [(a + b) / 2, (b - a) * 0.28] : [slot.x + slot.width / 2, 0];
    walkTo(x < middle ? middle + half : middle - half);
    const to = b - a > 20 ? x : next.x + next.width / 2;
    const [from, land] = [height(here, x), height(there, to)];
    legs.push({ a: x, b: to, from, land, long: Math.hypot(to - x, land - from) });
    [here, x] = [there, to];
  });
  const end = slots.at(-1);
  walkTo(x < end.x + end.width / 2 ? here.to + LEAD : here.from - LEAD);
  let sum = -LEAD;
  for (const leg of legs) [leg.start, sum] = [sum, sum + leg.long];
  return {
    long: sum - LEAD,
    at(far) {
      const leg = legs.find(({ start, long }) => far < start + long) ?? legs.at(-1);
      const u = (far - leg.start) / leg.long;
      const x = leg.a + (leg.b - leg.a) * u;
      const dir = Math.sign(leg.b - leg.a) || 1;
      if (leg.floor) return { x, y: height(leg.floor, x), dir };
      // 先往上提一点再飘下去，落地前收住；左右轻轻晃
      const ease = u * u * (3 - 2 * u);
      return { x: x + Math.sin(u * Math.PI * 4) * 2.4, y: leg.from + (leg.land - leg.from) * ease + Math.sin(u * Math.PI) * 6, dir, fly: Math.min(1, u * 8, (1 - u) * 8) };
    },
    // 走到这一层的 x 时走了多远；没走到那儿的，算最近的一头
    past(floor, x) {
      const [best] = legs.filter((leg) => leg.floor === floor).map((leg) => {
        const near = Math.min(Math.max(x, Math.min(leg.a, leg.b)), Math.max(leg.a, leg.b));
        return { off: Math.abs(near - x), at: leg.start + Math.abs(near - leg.a) };
      }).sort((a, b) => a.off - b.off);
      return best?.at ?? 0;
    },
  };
}

export const back = (g, { seats, width, seed, tall, floors, sun, moon }, { seat, w, h }) =>
  paintBackdrop(g, { w, h, slot: seats[seat], width, seed, tall, floors, sun, moon });
export const life = (g, { seats, width, seed, lamps, way }, { seat, h, ripple, images, quiet }, t, epoch) =>
  paintLife(g, { h, slot: seats[seat], width, seed, t, epoch, ripple, lamps, images, still: quiet, way });
export const still = ({ width, way }) => ((way?.long ?? width) * 0.5 + 30) / SPEED / 1000;
