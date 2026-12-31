import { rng, seedOf } from "./random.js";
import { build } from "./buildings.js";
import { Mesh } from "./mesh.js";

// 把一张平面图盖成一堆三角形：每栋房子一份，树和广场各一份，路一份。纯计算，网页和 iOS 用同一份。
//   返回 [{ mesh, at, base, axis, step, id }…]：mesh 是在原点盖的，搬到 at 就位；step 是第几件事带来的，没有 step 的一直都在
//   一栋房子的样子只看这件事的类别、标题和编号，和排第几、在哪座城没有关系
//   fresh：正在长的第几件，它的路先不铺。cache 记着盖过的，不重盖
const ORIGIN = [0, 0, 0];
export const seedFor = ({ title = "", id = "" }) => seedOf({ title: `${title}/${id}` });

export function assemble(things, layout, items, { fresh = NaN, cache = new Map() } = {}) {
  const piece = (key, frame, draw) => {
    if (!cache.has(key)) {
      const m = new Mesh();
      m.frame({ ...frame, o: ORIGIN });
      draw(m);
      cache.set(key, m.done());
    }
    return { mesh: cache.get(key), at: frame.o, base: frame.o, axis: frame.z };
  };
  const list = items.slice(0, layout.spots.length).map((item, step) => {
    const spot = layout.spots[step];
    const frame = things.frameOf(spot, layout);
    const seed = seedFor(item);
    const one = piece(`${step}/${item.key}/${seed}/${item.done === false}/${spot.x}`, frame, (m) => (things.build ?? build)(m, item, spot.foot, rng(seed), { ...frame, o: ORIGIN }));
    return { ...one, step, id: item.id };
  });
  list.push(...things.extras(layout, piece));
  const roads = new Mesh();
  things.roads(roads, layout, null, 1, items, fresh);
  list.push({ mesh: roads.done(), at: ORIGIN });
  return list;
}

export const lightsOf = (things) => things.flatMap(({ mesh, at }) => mesh.lights.map(([x, y, z, ...rest]) => [x + at[0], y + at[1], z + at[2], ...rest]));
