import { Ground as IslandGround } from "../island/ground.js";
import { grassOf, LANDS } from "../island/lands.js";
import * as island from "../island/layout.js";
import * as islandThings from "../island/things.js";
import { Ground as PlanetGround } from "../planet/ground.js";
import * as planet from "../planet/layout.js";
import * as planetThings from "../planet/things.js";
import { assemble, lightsOf } from "./assemble.js";
import { WATER } from "./ground.js";
import { SIDES } from "./kinds.js";
import { STYLE } from "./style.js";

// 不碰浏览器的入口：同样的种子、同样的事，iOS 和网页得到同一座城。
export const MAPS = {
  island: { ...island, Ground: IslandGround, things: islandThings },
  planet: { ...planet, Ground: PlanetGround, things: planetThings },
};

// 平面图，可以 JSON.stringify：每件事在哪、朝哪、走哪条路过去。items = [{ id, key, done }]，按时间从早到晚
export function plan(form, items, seed = 1) {
  const { layout, route } = MAPS[form];
  const map = layout(items.length, items, seed);
  const { radius, spots, links, branches } = map;
  return {
    form, seed, radius, water: WATER,
    sides: SIDES.map(({ name, color }) => ({ name, color })),
    spots: spots.map((spot, i) => ({ id: items[i].id, key: items[i].key, done: items[i].done !== false, ...spot })),
    routes: branches.map((_, i) => route(map, i).map(({ x, y, z }) => [x, y, z])),
    areas: map.areas?.map((area) => ({ ...area, name: LANDS[area.land].name, color: grassOf(area.land) })),
    links: links?.map(({ from, to, side }) => ({ from, to, side })) ?? branches.flatMap(({ from, side, sea }, i) => (from < 0 || sea ? [] : [{ from, to: i, side }])),
  };
}

// 整座城的三角形。SceneKit / Metal 直接用：
//   positions、normals 每点 3 个 Float32；colors 每点 RGBA 4 个 Uint8，A 是夜里自己发多亮；indices 是 Uint32
//   parts[i] = { step, id, first, count, base, axis }：第 i 份占哪段 indices；从 base 沿 axis 拉伸，就是楼长出来
//   lights = [[x, y, z, 大小, 0xRRGGBB]…]；ground 是地面，颜色已经算进顶点
export function model(form, items, seed = 1) {
  const { layout, Ground, things } = MAPS[form];
  const map = layout(items.length, items, seed);
  const list = assemble(things, map, items);
  const sum = (key) => list.reduce((all, one) => all + one.mesh[key].length, 0);
  const points = sum("colors");
  const [positions, normals, colors, indices] = [new Float32Array(points * 3), new Float32Array(points * 3), new Uint8Array(points * 4), new Uint32Array(sum("index"))];
  let [v, at] = [0, 0];
  const parts = list.map(({ mesh, at: moved, step, id, base, axis }) => {
    const [start, first] = [v, at];
    mesh.colors.forEach((color, k) => {
      for (let q = 0; q < 3; q++) [positions[v * 3 + q], normals[v * 3 + q]] = [mesh.verts[k * 6 + q] + moved[q], mesh.verts[k * 6 + 3 + q]];
      for (let q = 0; q < 4; q++) colors[v * 4 + q] = (color >>> (q * 8)) & 255;
      v++;
    });
    for (const k of mesh.index) indices[at++] = start + k;
    return { step, id, first, count: at - first, base, axis };
  });
  const ground = new Ground(seed);
  ground.update(map);
  return { positions, normals, colors, indices, parts, lights: lightsOf(list), ground: floor(ground, form === "planet" ? 0.1 : 0.3) };
}

const parts = (color) => [16, 8, 0].map((k) => ((color >> k) & 255) / 255);
const mix = (a, b, t) => a.map((k, i) => k + (b[i] - k) * Math.min(1, Math.max(0, t)));

// edge：离岸多远开始长草
function floor({ verts, index, tints, count }, edge) {
  const [positions, normals, colors] = [new Float32Array(count * 3), new Float32Array(count * 3), new Uint8Array(count * 4)];
  for (let k = 0; k < count; k++) {
    positions.set(verts.subarray(k * 7, k * 7 + 3), k * 3);
    normals.set(verts.subarray(k * 7 + 3, k * 7 + 6), k * 3);
    const inside = verts[k * 7 + 6];
    const grass = [...tints.subarray(k * 3, k * 3 + 3)];
    const land = mix(parts(STYLE.sand[1]), grass, (inside - edge) / 0.045);
    colors.set([...mix(parts(STYLE.deep), land, (inside + 0.75) / 0.63).map((c) => Math.round(c * 255)), 0], k * 4);
  }
  return { positions, normals, colors, tints, indices: index };
}
