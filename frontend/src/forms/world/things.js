import { mark as landmark, tower } from "../city/towers.js";
import { LANDS, palm, round } from "../island/lands.js";
import { boat } from "../island/things.js";
import { spot as spotAt } from "../planet/layout.js";
import { build as house } from "../town/buildings.js";
import { WATER } from "../town/ground.js";
import { Mesh } from "../town/mesh.js";
import { tree } from "../town/parts.js";
import { howMany, people } from "../town/people.js";
import { rng } from "../town/random.js";
import { cutAt, pave, stones } from "../town/roads.js";
import { STYLE } from "../town/style.js";
import { dirOf, HIGH } from "./layout.js";
import { PLACES, placeOf, realmAt } from "./realms.js";

// 世界里除了地面以外的东西。陆上是小镇的房子、城市的塔楼、树和山；海里是小岛和船；天上每件事坐着一朵云。
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => v.map((k) => k / (Math.hypot(...v) || 1));
const range = (random, a, b) => a + random() * (b - a);

export const place = (p, plan, lift = 0) => dirOf(p).map((k) => k * (plan.radius + lift + (p.lift ?? 0)));
export const frameOf = (spot, plan) => ({ o: place(spot, plan), x: spot.right, y: cross(spot.up, spot.right), z: spot.up, scale: 1 });

const RAINBOW = [0xff6f8e, 0xffa04d, 0xffd84d, 0x5fd68a, 0x4bb4ff, 0xa88bff];
const FLUFF = [[0, 0, 0.52], [0.42, 0.1, 0.36], [-0.42, 0.06, 0.38], [0.14, 0.4, 0.36], [-0.2, -0.38, 0.36], [0.26, -0.36, 0.34], [-0.26, 0.38, 0.32], [0.62, -0.12, 0.22], [-0.64, -0.12, 0.24]];

// 一朵托得住房子的云：顶上是平的
function cloud(m, size = 1) {
  for (const [x, y, r] of FLUFF) m.ball(x * size, y * size, -r * 0.62 * size, r * size, [0xffffff, 0.12], { flat: 0.62, rows: 7, sides: 13 });
}

function rainbow(m) {
  const n = 22;
  RAINBOW.forEach((color, i) => {
    const [out, into] = [0.98 - i * 0.075, 0.98 - (i + 1) * 0.075];
    for (let k = 0; k < n; k++) {
      const p = (t, r) => [Math.cos((t / n) * Math.PI) * r, 0, Math.sin((t / n) * Math.PI) * r - 0.08];
      m.slab([p(k, into), p(k + 1, into), p(k + 1, out), p(k, out)], 0.1, [color, 0.35]);
    }
  });
}

// 塔楼压矮一点，占地不变，才像长在星球上
const LOW = 0.6;
const squat = (foot) => foot.map((p) => p.map((k) => (k / LOW) * 0.92));

// 一件事画成什么，看它落在哪一处
export function build(m, item, foot, random, frame) {
  const side = placeOf(item, 0);
  if (PLACES[side].id === "city" && item.done !== false) return tower(m, item, squat(foot), random, { ...frame, scale: LOW });
  if (realmAt(side) === "air") {
    m.frame(frame);
    cloud(m);
  }
  if (realmAt(side) === "water" && !PLACES[side].keys.includes(item.key)) {
    // 坐船、钓鱼、冲浪：一条真的船
    const water = frame.o.map((k, i) => k + frame.z[i] * WATER);
    m.frame({ ...frame, o: water, scale: 1.55 });
    if (item.done !== false) return boat(m, Math.floor(random() * 2));
    m.box(0, 0, -0.04, 0.62, 0.62, 0.12, STYLE.paint.wood);
  }
  house(m, item, foot, random, frame);
}

const markOf = {
  town: (m, spot, random) => LANDS[2].mark(m, spot.foot, random, spot.first),
  city(m, spot, random) {
    m.frame({ ...m.home, scale: spot.first ? LOW : 1 });
    landmark(m, spot.first ? squat(spot.foot) : spot.foot, random, spot.first);
  },
  grove: (m, spot, random) => LANDS[3].mark(m, spot.foot, random, spot.first),
  peak: (m, spot, random) => LANDS[0].mark(m, spot.foot, random, spot.first),
  sea(m, spot, random) {
    m.frame({ ...m.home, scale: 0.78 });
    LANDS[1].mark(m, spot.foot, random, spot.first);
  },
  sky(m, spot) {
    if (spot.first) rainbow(m);
    m.frame({ ...m.home, o: m.home.o.map((k, i) => k + m.home.x[i] * (spot.first ? -0.9 : 0)) });
    cloud(m, spot.first ? 0.62 : 0.8);
    if (!spot.first) return;
    m.frame({ ...m.home, o: m.home.o.map((k, i) => k + m.home.x[i] * 0.9) });
    cloud(m, 0.55);
  },
};

// 大树：一切从这里开始。做过的事越多，长得越大，枝头的果子也越多
function heart(m, count) {
  const s = 0.8 + 0.75 * (1 - Math.exp(-count / 26));
  m.lathe(0, 0, [[0.2 * s, 0], [0.1 * s, 0.16 * s], [0.085 * s, 0.7 * s]], STYLE.paint.trunk, { sides: 10, soft: true });
  const leaves = [[0, 0, 1.12, 0.52, 0x4fcf83], [0.38, 0.1, 0.9, 0.36, 0x6fdc84], [-0.38, 0.06, 0.94, 0.38, 0x43c07b], [0.06, 0.34, 0.95, 0.36, 0x3cb573], [-0.04, -0.32, 0.92, 0.36, 0x85e58c], [0.1, -0.04, 1.46, 0.34, 0x8fea92]];
  for (const [x, y, z, r, color] of leaves) m.ball(x * s, y * s, z * s, r * s, color, { rows: 8, sides: 14 });
  const fruit = [STYLE.paint.red, STYLE.paint.gold, STYLE.paint.pink, STYLE.paint.orange, 0xffffff];
  for (let i = 0; i < Math.min(22, count); i++) {
    const [x, y, z, r] = leaves[i % leaves.length];
    const a = i * 2.4;
    const up = Math.sin(i * 1.7) * 0.6;
    const c = Math.sqrt(1 - up * up);
    m.ball((x + Math.cos(a) * c * r) * s, (y + Math.sin(a) * c * r) * s, (z + up * r) * s, 0.055, [fruit[i % fruit.length], 0.7], { rows: 5, sides: 8 });
  }
  m.light(0, -0.4, 0.9 * s, 1.8);
}

const LEAF = { town: STYLE.lands.bloom.leaf, grove: STYLE.lands.grove.leaf, city: STYLE.paint.leaf.slice(0, 3) };
const FEW = 520;

export function* extras(plan, piece) {
  const count = plan.spots.length;
  yield piece(`heart/${count}/${plan.radius}`, frameOf(plan.start, plan), (m) => heart(m, count));
  for (const [k, spot] of plan.marks.entries()) {
    const frame = frameOf(spot, plan);
    yield { ...piece(`mark/${k}/${spot.side}/${spot.x}`, frame, (m) => {
      m.home = { ...frame, o: [0, 0, 0] }; // 站的地方，样式里还要再挪再缩时用
      markOf[PLACES[spot.side].id](m, spot, rng(plan.seed * 31 + k * 97 + 5));
    }), step: spot.step };
  }
  // 房子之间种树，是哪一处就种哪种。落点固定，房子盖过来就让开
  const random = rng(plan.seed + 900);
  const firm = [...plan.spots, ...plan.marks].filter((s) => realmAt(s.side) !== "air" && !s.afloat);
  for (let i = 0; i < FEW; i++) {
    const z = 1 - (2 * (i + 0.5)) / FEW;
    const a = i * 2.39996 + random() * 0.4;
    const r = Math.sqrt(1 - z * z);
    const dir = [Math.cos(a) * r, Math.sin(a) * r, z];
    const [size, kind, tint] = [0.75 + random() * 0.55, random(), random()];
    if (random() > STYLE.trees * 0.85) continue;
    let [near, side] = [Math.acos(Math.min(1, dir[0] * plan.start.x + dir[1] * plan.start.y + dir[2] * plan.start.z)) * plan.radius, 0];
    for (const s of firm) {
      const far = Math.acos(Math.min(1, s.x * dir[0] + s.y * dir[1] + s.z * dir[2])) * plan.radius;
      if (far < near) [near, side] = [far, s.side];
    }
    const { id } = PLACES[side];
    if (near < 0.68 || near > 0.98 || id === "sea") continue;
    yield piece(`tree/${i}/${id}/${plan.radius}`, frameOf(spotAt(dir, side), plan), (m) => {
      const leaf = LEAF[id];
      if (!leaf || kind < 0.2) tree(m, () => tint, 0, 0, size * 1.1, 0.1);
      else round(m, 0, 0, size * 0.72, leaf[Math.floor(tint * leaf.length)]);
    });
  }
  // 小岛边上的棕榈
  for (const [k, spot] of plan.spots.entries()) {
    if (realmAt(spot.side) !== "water" || spot.afloat) continue;
    yield { ...piece(`palm/${k}/${spot.x}`, frameOf(spot, plan), (m) => {
      const one = rng(k * 71 + 3);
      for (const [x, y] of [[-0.46, 0.34], [0.44, 0.4]]) palm(m, x, y, range(one, 0.8, 1.15), one);
    }), step: k };
  }
}

// 陆上是路，水上是浮标，天上是一串小星星
export function roads(m, plan, only, grown, items, without) {
  plan.branches.forEach((branch, i) => {
    if ((only !== null && i !== only) || i === without) return;
    const realm = realmAt(branch.side);
    const nodes = branch.path.map((k) => plan.nodes[k]);
    const low = realm === "water" ? WATER : 0;
    const points = cutAt(nodes.map((n) => place(n, plan, low)), grown);
    const ups = points.map(unit);
    const tint = PLACES[branch.side].line;
    if (realm === "land") {
      pave(m, points, ups, { lift: 0.016, width: 0.085 });
      stones(m, points, ups, 0, { tint, size: 0.028 });
    } else stones(m, points, ups, 0, { tint, every: realm === "air" ? 0.2 : 0.26, size: realm === "air" ? 0.036 : 0.03, lift: 0.025, glow: 0.8 });
  });
}

// 绕着 axis 转 angle：写进 out，不新建
function turn(out, [x, y, z], angle) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const t = 1 - c;
  out[0] = t * x * x + c; out[1] = t * x * y + s * z; out[2] = t * x * z - s * y;
  out[3] = t * x * y - s * z; out[4] = t * y * y + c; out[5] = t * y * z + s * x;
  out[6] = t * x * z + s * y; out[7] = t * y * z - s * x; out[8] = t * z * z + c;
  return out;
}

// 绕着星球上的一点慢慢转的东西：axis 是圆心，far 是离圆心多远（弧度）
function circling(plan, axis, far, lift, speed, from, draw, more) {
  const m = new Mesh();
  const side = unit(cross(axis, Math.abs(axis[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
  const dir = axis.map((k, i) => k * Math.cos(far) + side[i] * Math.sin(far));
  const ahead = unit(cross(axis, dir)); // 转起来时前进的方向
  m.frame({ o: dir.map((k) => k * (plan.radius + lift)), x: ahead, y: cross(dir, ahead), z: dir });
  draw(m);
  const pose = { spin: [1, 0, 0, 0, 1, 0, 0, 0, 1] };
  return { mesh: m.done(), ...more, pose(t) {
    turn(pose.spin, axis, from + t * speed);
    return pose;
  } };
}

function plane(m) {
  const { white, red, gold, blue } = STYLE.paint;
  m.ball(0, 0, 0, 0.11, white, { rows: 6, sides: 10 });
  m.box(-0.06, 0, -0.08, 0.44, 0.16, 0.16, white);
  m.ball(0.17, 0, 0, 0.085, red, { rows: 6, sides: 10 });
  m.box(0, 0, -0.03, 0.16, 0.72, 0.035, gold);
  m.box(-0.28, 0, 0, 0.09, 0.3, 0.03, gold);
  m.box(-0.28, 0, 0.02, 0.1, 0.03, 0.17, blue);
}

// 会动的：慢慢飘的云、海上的船、一架小飞机、路上的小人
export function movers(plan) {
  const random = rng(plan.seed + 401);
  const list = [];
  const [sea, sky] = ["sea", "sky"].map((id) => plan.homes[PLACES.findIndex((one) => one.id === id)]);
  for (let i = 0; i < STYLE.clouds + 1; i++) {
    const far = range(random, 0.55, 1.35);
    const size = range(random, 0.3, 0.5) * Math.min(1.5, 0.6 + plan.radius * 0.16);
    list.push(circling(plan, sky, far, HIGH + range(random, 0.2, 0.7), 0.012 + random() * 0.01, i * 1.26 + random(), (m) => {
      for (let k = 0; k < 5; k++) m.ball((k - 2) * 0.55 * size, (random() - 0.5) * 0.5 * size, 0, (0.62 - Math.abs(k - 2) * 0.13) * size, 0xffffff, { flat: 0.6 });
    }, { cloud: true }));
  }
  for (let i = 0; i < 2; i++)
    list.push(circling(plan, sea, 0.42 + i * 0.22, WATER + 0.02, i ? 0.028 : -0.034, 2.4 + i * 2.2, (m) => {
      // 船头朝 -x，往前走要掉个头
      if (i) m.frame({ o: m.o, x: m.ax.map((k) => -k), y: m.ay.map((k) => -k), z: m.az });
      boat(m, i);
    }));
  list.push(circling(plan, unit(sky.map((k, i) => k + sea[i] * 0.4)), 0.95, HIGH + 1.25, 0.09, 1, plane));
  const trim = Math.ceil(0.5 / plan.radius / 0.03);
  const walks = plan.branches.filter((b) => !b.sea).map(({ path }) => path.slice(trim, -trim).map((k) => place(plan.nodes[k], plan)));
  const home = frameOf(plan.start, plan);
  const around = Array.from({ length: 25 }, (_, i) => {
    const [x, y] = [Math.cos(i * 0.2618) * 0.6, Math.sin(i * 0.2618) * 0.6];
    return unit(home.o.map((v, q) => v + home.x[q] * x + home.y[q] * y)).map((k) => k * plan.radius);
  });
  list.push(...people([around, ...walks], howMany(plan.spots.length), plan.seed, unit));
  return list;
}
