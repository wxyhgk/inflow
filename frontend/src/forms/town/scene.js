import { assemble, lightsOf } from "./assemble.js";
import { RISE, spring, squash } from "./growth.js";
import { Mesh } from "./mesh.js";
import { Renderer } from "./renderer.js";
import { fall, stars } from "./weather.js";

// 一座城的画面：把布局、事情和建筑样式合成三角形，交给 renderer。是形式的一层，接口与别的层一样。
//   shape = { Ground, sun(stage), world(layout), frameOf(spot, layout), extras(layout), roads(mesh, layout, only, grown, items, without), movers(layout) }
export function scene(shape) {
  return {
    id: "town",
    draw(stage, g) {
      const s = (stage.town ??= make(stage, shape));
      if (!s) return;
      const { layout, show, camera } = stage;
      const items = show ? [...stage.items, show.item] : stage.items;
      const fresh = show ? stage.items.length : NaN;
      const grown = show ? show.open : 1;
      if (shape.neighbours) meet(s, shape, stage);
      compose(s, shape, stage, layout, items, fresh);
      const wasGround = s.ground.update(layout, fresh, Math.round(Math.min(1.12, Math.max(grown, 0)) * 100) / 100);
      if (wasGround) s.renderer.ground(s.ground);

      const reach = show ? Math.max(show.grow, show.open > 0 ? 1 : 0) : 1;
      if (show && s.reach !== reach) {
        const m = new Mesh();
        shape.roads(m, layout, fresh, reach, items);
        s.live = s.renderer.fill(s.renderer.live, [{ mesh: m }])[0];
      }
      if (show && s.reach !== reach) s.version++;
      s.reach = show ? reach : null;

      // 不动的接成几大段一次画完，动着的各画各的
      const draws = [];
      let moving = wasGround;
      let run = null;
      s.things.forEach((thing, i) => {
        const [first, count] = s.ranges[i];
        const tall = tallOf(stage, thing, fresh, grown);
        const hover = thing.id !== undefined && stage.hover === thing.id;
        if (tall === 1 && !hover) {
          if (run && run.first + run.count === first) run.count += count;
          else draws.push((run = { batch: s.renderer.still, first, count }));
          return;
        }
        if (tall !== 1 && tall !== thing.tall) moving = true;
        thing.tall = tall;
        const puff = hover ? 1.09 : 1;
        const [wide, high] = squash(tall);
        draws.push({ batch: s.renderer.still, first, count, base: thing.base, axis: thing.axis, stretch: [wide * puff, high * puff], lift: hover ? 1.1 : 1 });
      });
      if (show) draws.push({ batch: s.renderer.live, first: 0, count: s.live[1] });
      // 窄屏上云会飘到标题底下，就不画了
      const clouds = !stage.plain && (stage.wide || !stage.taken);
      if (s.movers) for (const [i, one] of s.movers.entries()) if (clouds || !one.cloud) draws.push({ batch: s.floats, first: s.floatRanges[i][0], count: s.floatRanges[i][1], quiet: true, ...one.pose(stage.air) });

      for (const one of s.next?.draws ?? []) draws.push(one.pose ? { ...one, ...one.pose(stage.air) } : one);

      const sun = shape.sun(stage);
      const key = `${sun.map((k) => k.toFixed(3))}/${stage.hover}/${s.version}`;
      const dirty = moving || s.shaded !== key;
      s.shaded = moving ? null : key;
      const world = shape.world(layout, stage);
      stars(stage, g);
      g.drawImage(s.renderer.draw({ ...world, ...stage.sky, view: camera.view, sun, w: stage.w, h: stage.h, dpr: g.canvas.width / stage.w, time: stage.air, detail: stage.detail }, draws, dirty), 0, 0, stage.w, stage.h);
      fall(stage, g);
    },
  };
}

function tallOf(stage, thing, fresh, grown) {
  if (thing.step === fresh) return Math.max(0, grown);
  const since = stage.rising.get(thing.step);
  if (since === undefined) return 1;
  const t = Math.max(0, stage.time - since);
  if (t < RISE) return spring(t);
  stage.rising.delete(thing.step);
  return 1;
}

function make(stage, shape) {
  const renderer = Renderer.make();
  if (!renderer) return null;
  return { renderer, ground: new shape.Ground(stage.seed), cache: new Map(), things: [], ranges: [], version: 0, live: [0, 0], floats: renderer.batch() };
}

// 邻岛变了才重新盖
function meet(s, shape, stage) {
  if (s.met === stage.harbour) return;
  s.met = stage.harbour;
  s.signature = null; // 灯要重新数
  const { parts, grounds, lights, movers } = shape.neighbours(stage.harbour ?? [], shape);
  s.nextBatch ??= s.renderer.batch();
  const ranges = s.renderer.fill(s.nextBatch, [...parts.map((p) => p.thing), ...movers]);
  const draws = [];
  parts.forEach(({ place }, i) => {
    const [first, count] = ranges[i];
    const last = draws.at(-1);
    if (last?.place === place) last.count += count;
    else draws.push({ batch: s.nextBatch, first, count, place, ...place });
  });
  movers.forEach(({ pose }, i) => draws.push({ batch: s.nextBatch, first: ranges[parts.length + i][0], count: ranges[parts.length + i][1], quiet: true, pose }));
  s.next = { draws, lights };
  grounds.forEach((ground, i) => s.renderer.ground(ground, i + 1));
  s.renderer.keep(grounds.length + 1);
}

// 事情或布局变了才重新拼
function compose(s, shape, stage, layout, items, fresh) {
  const signature = `${layout.spots.length}/${fresh}/${layout.radius}/${items.map((i) => `${i.key}/${i.title}/${i.id}${i.done === false ? "-" : ""}`).join()}`;
  if (signature === s.signature) return;
  s.signature = signature;
  s.version++;
  if (s.cache.size > 900) s.cache.clear();
  s.things = assemble(shape, layout, items, { fresh, cache: s.cache });
  s.ranges = s.renderer.fill(s.renderer.still, s.things);
  s.renderer.lights([...lightsOf(s.things.filter((t) => t.step !== fresh)), ...(s.next?.lights ?? [])]);
  const moved = `${layout.spots.length}/${layout.shape}`;
  if (s.moved === moved) return;
  s.moved = moved;
  s.movers = shape.movers(layout);
  s.floatRanges = s.renderer.fill(s.floats, s.movers);
}
