import { mix, smooth, span } from "../draw.js";
import { ATTRACTORS, orbit } from "../algorithms/attractors.js";
import { fromPicture, fromWords, matchClouds } from "../algorithms/cloud.js";
import { Dust } from "../algorithms/dust.js";
import { gradient } from "../algorithms/palette.js";
import { rng, seedOf } from "../algorithms/random.js";

const SECONDS = 3.6;
const HUES = 256;

// 替换 shatter：字散进一团混沌（奇异吸引子），星云转了一圈，忽然看清是一幅画。
// 每件事按种子落进不同的一种混沌。
export const nebula = {
  id: "nebula",
  seconds: SECONDS,
  start(stage, show) {
    const random = rng(seedOf(show.item));
    const n = stage.wide ? 13000 : 7000;
    const kind = ATTRACTORS[Math.floor(random() * ATTRACTORS.length)];
    const colorAt = gradient(stage);
    const shift = random();
    const tint = new Float32Array(HUES * 3);
    for (let i = 0; i < HUES; i++) colorAt(shift + i / HUES).forEach((v, k) => (tint[i * 3 + k] = v / 255));
    show.nebula = {
      n, kind, tint, random, match: null, goal: null,
      late: new Float32Array(n).map(() => random()),
      from: fromWords(stage, show, n, random),
      cloud: orbit(kind, n),
      seen: new Float32Array(n * 2),
      hue: new Uint16Array(n),
      spin: random() * 6,
      dust: new Dust(stage.w, stage.h),
    };
  },
  draw(stage, g, p, dt, show) {
    const s = show.nebula;
    const t = p * SECONDS;
    show.veil = smooth(span(t, 0, 0.5));
    s.goal ??= fromPicture(stage, show, s.n, s.random);
    if (t < 2.75) swirl(stage, s, t, dt); // 之后都已落定，不必再算
    if (s.goal && !s.match && t > 1.9) s.match = matchClouds(s.seen, s.goal.points);

    const { n, from, seen, late, hue, tint, match, goal, dust } = s;
    const call = span(t, 1.95, 3.05);
    const shine = stage.wide ? 0.42 : 0.5;
    for (let i = 0; i < n; i++) {
      const wait = late[i] * 0.55;
      const leave = smooth(span(t, wait, 0.75 + wait));
      const c = hue[i] * 3;
      let x = mix(from[i * 2], seen[i * 2], leave);
      let y = mix(from[i * 2 + 1], seen[i * 2 + 1], leave);
      let r = tint[c];
      let gr = tint[c + 1];
      let b = tint[c + 2];
      if (match) {
        const land = smooth(span(call, late[i] * 0.45, 0.5 + late[i] * 0.45));
        const to = match[i];
        x = mix(x, goal.points[to * 2], land);
        y = mix(y, goal.points[to * 2 + 1], land);
        r = mix(r, goal.colors[to * 3], land);
        gr = mix(gr, goal.colors[to * 3 + 1], land);
        b = mix(b, goal.colors[to * 3 + 2], land);
      }
      dust.add(x, y, r * shine, gr * shine, b * shine);
    }
    dust.show(g, Math.exp(-dt * mix(10, 30, smooth(call))), 1 - span(t, SECONDS - 0.3, SECONDS));
  },
  end(stage, show) {
    show.nebula = null;
  },
};

// 每个点沿吸引子往前走，整团再慢慢转。颜色按它在云里的方位和高低。
function swirl(stage, s, t, dt) {
  const { kind, cloud, seen, hue, n } = s;
  const [cx, cy, cz] = kind.center;
  const size = (Math.min(stage.w * 0.42, stage.h * 0.36) / kind.size) * mix(0.7, 1.1, smooth(span(t, 0, 2.2)));
  const turn = s.spin + t * 1.15;
  const ct = Math.cos(turn);
  const st = Math.sin(turn);
  const cl = Math.cos(kind.tilt);
  const sl = Math.sin(kind.tilt);
  const steps = Math.min(4, Math.max(1, Math.round(dt * 120)));
  for (let i = 0; i < n; i++) {
    const c = i * 3;
    for (let k = 0; k < steps; k++) kind.step(cloud, c, kind.h * 0.6);
    const x = cloud[c] - cx;
    const y = cloud[c + 1] - cy;
    const z = cloud[c + 2] - cz;
    if (!(x * x + y * y + z * z < kind.size * kind.size * 16)) {
      // 积分误差偶尔会让点飞走，接回前一个点的位置
      const back = c ? c - 3 : (n - 1) * 3;
      cloud.copyWithin(c, back, back + 3);
      continue;
    }
    const u = x * ct - y * st;
    const v = x * st + y * ct;
    const near = 1 / (1 - ((v * sl + z * cl) / kind.size) * 0.28);
    seen[i * 2] = stage.focus.x + u * size * near;
    seen[i * 2 + 1] = stage.focus.y + (v * cl - z * sl) * size * near;
    hue[i] = (((x + y * 0.6 + z * 0.8) / kind.size) * 0.45 + 2) * HUES % HUES;
  }
}
