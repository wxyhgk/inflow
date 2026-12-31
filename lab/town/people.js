import { rng } from "../algorithms/random.js";
import { Mesh } from "./mesh.js";
import { PAINT as P, pick } from "./parts.js";
import { STYLE } from "./style.js";

// 小人：沿着路走，走到头歇一会儿再回来。样子和走哪条路都由编号决定。
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => v.map((k) => k / (Math.hypot(...v) || 1));

function person(random) {
  const m = new Mesh();
  const s = 1.05 + random() * 0.35;
  const shirt = pick(random, [P.red, P.gold, P.blue, P.pink, P.white, P.orange, 0x8d63ee]);
  m.lathe(0, 0, [[0.026 * s, 0], [0.042 * s, 0.035 * s], [0.034 * s, 0.1 * s], [0.012 * s, 0.13 * s]], shirt, { sides: 9, soft: true });
  m.ball(0, 0, 0.16 * s, 0.037 * s, pick(random, [0xffdcb8, 0xf2b98d, 0xc98a5e]), { rows: 6, sides: 9 });
  const hat = random();
  if (hat < 0.35) m.lathe(0, 0, [[0.055 * s, 0.175 * s], [0.03 * s, 0.185 * s], [0.026 * s, 0.21 * s], [0, 0.215 * s]], pick(random, [P.gold, P.red, P.blue]), { sides: 9 });
  else m.lathe(0, 0, [[0.039 * s, 0.158 * s], [0.034 * s, 0.185 * s], [0, 0.202 * s]], pick(random, [P.ink, P.wood, 0x5a3b2e]), { sides: 9, soft: true });
  return m.done();
}

export const howMany = (count) => Math.min(STYLE.crowd, Math.ceil(1 + count * STYLE.people));

// paths：每条是世界坐标的一串点；upAt(p) 是那里的「上」
export function people(paths, count, seed, upAt) {
  const usable = paths.filter((path) => path.length > 1);
  if (!usable.length) return [];
  return Array.from({ length: count }, (_, i) => {
    const random = rng(seed * 613 + i * 71 + 9);
    const path = usable[Math.floor(random() * usable.length)];
    const lengths = [0];
    for (let k = 1; k < path.length; k++) lengths.push(lengths[k - 1] + Math.hypot(...path[k].map((v, q) => v - path[k - 1][q])));
    const all = lengths.at(-1);
    const [speed, start, rest, aside] = [0.13 + random() * 0.09, random() * 60, 1.5 + random() * 3, (random() - 0.5) * 0.09];
    const walk = all / speed;
    return {
      mesh: person(random),
      pose(t) {
        let q = (t + start) % ((walk + rest) * 2);
        const back = q > walk + rest;
        if (back) q -= walk + rest;
        const gone = Math.min(1, q / walk);
        const at = (back ? 1 - gone : gone) * all;
        let k = 1;
        while (k < lengths.length - 1 && lengths[k] < at) k++;
        const p = (at - lengths[k - 1]) / (lengths[k] - lengths[k - 1] || 1);
        const here = path[k - 1].map((v, j) => v + (path[k][j] - v) * p);
        const up = upAt(here);
        const ahead = unit(path[k].map((v, j) => v - path[k - 1][j]));
        const side = unit(cross(ahead, up));
        const hop = gone < 1 ? Math.abs(Math.sin(t * 9 + i)) * 0.022 : 0;
        return { move: here.map((v, j) => v + side[j] * aside + up[j] * (0.02 + hop)), spin: [...side, ...cross(up, side), ...up] };
      },
    };
  });
}

// 立着的东西怎么转到面朝 ahead
export function facing(up, ahead) {
  const side = unit(cross(ahead, up));
  return [...unit(cross(up, side)), ...unit(side.map((k) => -k)), ...up];
}
