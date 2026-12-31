import { mix, smooth, span } from "../draw.js";
import { fromPicture, fromWords, matchClouds } from "../algorithms/cloud.js";
import { CurlField } from "../algorithms/curl.js";
import { Dust } from "../algorithms/dust.js";
import { gradient } from "../algorithms/palette.js";
import { rng, seedOf } from "../algorithms/random.js";

const SECONDS = 3;

// 替换 shatter：一阵风从左吹过，字化成彩色的烟，乱流卷起来，又忽然落成一幅画。
export const flow = {
  id: "flow",
  seconds: SECONDS,
  start(stage, show) {
    const random = rng(seedOf(show.item));
    const n = stage.wide ? 13000 : 7000;
    const at = fromWords(stage, show, n, random);
    const colorAt = gradient(stage);
    const tint = new Float32Array(n * 3);
    const late = new Float32Array(n);
    const drift = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const across = at[i * 2] / stage.w;
      colorAt(across * 0.9 + at[i * 2 + 1] / stage.h * 0.5 + random() * 0.08).forEach((v, k) => (tint[i * 3 + k] = v / 255));
      late[i] = across * 0.55 + random() * 0.18; // 风从左往右吹
      drift[i] = 0.45 + random() * 1.1;
    }
    show.flow = {
      n, at, tint, late, drift, random, match: null, goal: null,
      field: new CurlField(random, stage.w, stage.h),
      dust: new Dust(stage.w, stage.h),
    };
  },
  draw(stage, g, p, dt, show) {
    const s = show.flow;
    const t = p * SECONDS;
    show.veil = smooth(span(t, 0, 0.5));
    s.goal ??= fromPicture(stage, show, s.n, s.random);
    if (s.goal && !s.match && t > 1.25) s.match = matchClouds(s.at, s.goal.points);
    s.field.update(t * 0.55);
    const wind = Math.min(stage.w, 1200) * 0.42;
    const speed = [0, 0];
    const call = smooth(span(t, 1.3, 2.35));
    const shine = (stage.wide ? 0.34 : 0.4) * mix(1, 0.75, call);
    for (let i = 0; i < s.n; i++) {
      const x = i * 2;
      const y = x + 1;
      const loose = span(t, s.late[i], s.late[i] + 0.35);
      if (loose > 0) {
        s.field.read(s.at[x], s.at[y], speed);
        const go = loose * (1 - call) * wind * s.drift[i] * dt;
        s.at[x] += (speed[0] + 0.5 * (1 - loose)) * go;
        s.at[y] += (speed[1] - 0.12) * go;
      }
      let r = s.tint[i * 3];
      let gr = s.tint[i * 3 + 1];
      let b = s.tint[i * 3 + 2];
      if (s.match && call > 0) {
        const to = s.match[i];
        const pull = 1 - Math.exp(-dt * call * call * 13 * s.drift[i]);
        s.at[x] += (s.goal.points[to * 2] - s.at[x]) * pull;
        s.at[y] += (s.goal.points[to * 2 + 1] - s.at[y]) * pull;
        const own = smooth(span(call, 0.55, 1));
        r = mix(r, s.goal.colors[to * 3], own);
        gr = mix(gr, s.goal.colors[to * 3 + 1], own);
        b = mix(b, s.goal.colors[to * 3 + 2], own);
      }
      s.dust.add(s.at[x], s.at[y], r * shine, gr * shine, b * shine);
    }
    // 乱的时候拖尾长，成形时收干净
    s.dust.show(g, Math.exp(-dt * mix(5.5, 26, call)), 1 - span(t, SECONDS - 0.3, SECONDS));
  },
  end(stage, show) {
    show.flow = null;
  },
};
