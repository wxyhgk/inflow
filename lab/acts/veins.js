import { glow, mix, smooth, span } from "../draw.js";
import { colonize } from "../algorithms/colonize.js";
import { createNoise3D } from "../algorithms/noise.js";
import { hexes } from "../algorithms/palette.js";
import { rng, seedOf } from "../algorithms/random.js";

const SECONDS = 2.5;
const ARRIVE = 2.05;
const MOST = 3600;
const WIDTHS = [1, 2, 3.4]; // 梢、枝、主脉

// 替换 climb：光一路往上走，沿途像闪电一样炸出无数条摸索的细枝；走到位置时，所有细枝把光收回来，只剩真正的那一根。
export const veins = {
  id: "veins",
  seconds: SECONDS,
  start(stage, show) {
    show.veil = 0;
    show.route = stage.form.route(stage.layout, stage.items.length);
    const { route } = show;
    const random = rng(seedOf(show.item));
    const noise = createNoise3D(random);
    // 只从路上不多的几处冒头，光走到哪里，哪里才开始长
    const start = [0.02, 0.36, 0.58, 0.74, 0.88, 1].map((where) => {
      const at = Math.min(1, where + random() * 0.06);
      const n = route[Math.floor(at * (route.length - 1))];
      return { x: n.x, y: n.y, birth: at * 0.55 };
    });
    // 养分一团一团的，枝条才会绕、会分叉，不会排成鱼骨
    const foods = [];
    for (let tries = 0; foods.length < 1500 && tries < 16000; tries++) {
      const by = route[Math.floor(random() ** 0.6 * route.length)]; // 越往上越密
      const angle = random() * Math.PI * 2;
      const reach = Math.sqrt(random()) * 0.36;
      const spot = { x: by.x + Math.cos(angle) * reach, y: by.y + Math.sin(angle) * reach };
      if (spot.y > 0.01 && noise(spot.x * 9, spot.y * 6, 0) + (random() - 0.5) * 0.5 > 0.06) foods.push(spot);
    }
    show.veins = {
      colony: colonize(start, foods, { step: 0.0095, sight: 0.13, kill: 0.0135, rounds: 58, most: MOST }),
      known: 0,
      deepest: 1,
      depth: new Uint16Array(MOST), // 离主路多远：收回时从最远的梢开始
      load: new Uint16Array(MOST), // 托着多少细枝：越多越粗
      family: new Uint8Array(MOST),
      x: new Float32Array(MOST),
      y: new Float32Array(MOST),
    };
  },
  draw(stage, g, p, dt, show) {
    const t = p * SECONDS;
    const now = span(t, 0, 1.6);
    learn(show.veins, now);
    const { colony, depth, deepest, load, family, x, y } = show.veins;
    const { nodes } = colony;
    const colors = hexes(stage);
    show.grow = smooth(span(t, 0.2, ARRIVE));
    show.veil = 0.75 * smooth(span(t, 0, 0.4)) * (1 - smooth(span(t, 1.5, ARRIVE)));
    const head = smooth(span(t, 0, ARRIVE)) * (show.route.length - 1);
    const back = smooth(span(t, 1.35, ARRIVE + 0.1)); // 0 全长着，1 全收回
    const edge = (1 - back) * (deepest + 1);
    const tips = new Path2D();
    // 同一簇、同样粗的线归到一起，几千段也只描十几次
    const groups = new Map();
    nodes.forEach((n, i) => {
      const spot = stage.at(n);
      x[i] = spot.x;
      y[i] = spot.y;
      if (n.parent < 0 || depth[i] > edge) return;
      const width = load[i] > 70 ? 2 : load[i] > 9 ? 1 : 0;
      const color = family[i] % colors.length;
      const key = color * WIDTHS.length + width;
      if (!groups.has(key)) groups.set(key, { color: colors[color], width: WIDTHS[width], path: new Path2D() });
      const { path } = groups.get(key);
      path.moveTo(x[n.parent], y[n.parent]);
      path.lineTo(x[i], y[i]);
      if (back > 0 ? depth[i] <= edge - 2.5 : now - n.birth >= 0.035) return;
      tips.moveTo(x[n.parent], y[n.parent]);
      tips.lineTo(x[i], y[i]);
    });

    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    const flicker = 0.85 + 0.15 * Math.sin(t * 31) * Math.sin(t * 17);
    for (const { color, width, path } of groups.values()) {
      g.strokeStyle = color;
      for (const [spread, alpha] of [[9, 0.05], [5, 0.08], [2.4, 0.16]]) {
        g.globalAlpha = alpha * flicker; // 由外到里三层晕
        g.lineWidth = width * spread + 2;
        g.stroke(path);
      }
      g.globalAlpha = 0.9 * flicker;
      g.lineWidth = width;
      g.stroke(path);
    }
    g.strokeStyle = "#FFFFFF";
    g.globalAlpha = 0.95;
    g.lineWidth = 2;
    g.stroke(tips);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";

    const tail = Math.max(0, head - 18);
    const fade = 1 - span(t, ARRIVE, SECONDS);
    for (let i = Math.floor(tail); i <= head; i++) {
      const spot = stage.at(show.route[i]);
      const near = span(i, tail - 1, head) * fade;
      glow(stage, g, spot.x, spot.y, 7 + near * mix(26, 40, back), near * 0.75);
    }
  },
  end(stage, show) {
    show.veil = 0;
    show.grow = 1;
    show.veins = null;
  },
};

// 长到 now，并把新长出来的登记好
function learn(s, now) {
  const { nodes, grow } = s.colony;
  grow(now);
  for (; s.known < nodes.length; s.known++) {
    const i = s.known;
    const { parent } = nodes[i];
    s.depth[i] = parent < 0 ? 0 : s.depth[parent] + 1;
    s.family[i] = parent < 0 ? i : s.family[parent];
    s.deepest = Math.max(s.deepest, s.depth[i]);
    for (let k = i; k >= 0; k = nodes[k].parent) s.load[k]++;
  }
}
