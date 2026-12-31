import { burst, glow, outBack, smooth, span } from "../draw.js";
import { hexes } from "../algorithms/palette.js";
import { rng, seedOf } from "../algorithms/random.js";
import { Ruffle } from "../algorithms/ruffle.js";

const SECONDS = 2.2;
const OPEN = 1.35;
const STEPS = 84;
const KEEP = 6; // 每隔几步留下一圈
const FADE = 30; // 一圈过这么多步就淡去：中间让给灯，只见波纹往外荡

// 替换 bloom：灯亮起时，四周长出一朵起皱的珊瑚花，一圈一种颜色的霓虹线，再像呼气一样散开。
export const coral = {
  id: "coral",
  seconds: SECONDS,
  overlap: 0.35,
  start(stage, show) {
    show.veil = 0;
    show.coral = { ruffle: new Ruffle(rng(seedOf(show.item))), done: 0, layers: [] };
    const lamp = stage.lampAt(stage.items.length);
    burst(stage, lamp.x, lamp.y, 40, 300);
    stage.pulse(0.8);
  },
  draw(stage, g, p, dt, show) {
    const s = show.coral;
    const t = p * SECONDS;
    show.open = outBack(span(t, 0.05, 0.75));
    const want = Math.floor(smooth(span(t, 0, OPEN)) * STEPS);
    while (s.done < want) {
      s.ruffle.step(7);
      s.done++;
      if (s.done % KEEP) continue;
      s.layers.push({ points: s.ruffle.outline(), born: s.done });
    }
    const live = s.ruffle.outline();
    const lamp = stage.lampAt(stage.items.length);
    const leave = smooth(span(t, OPEN + 0.1, SECONDS));
    const unit = ((stage.size * 0.2) / 260) * (1 + leave * 0.45);
    const colors = hexes(stage);
    glow(stage, g, lamp.x, lamp.y, stage.size * 0.34, 0.6 * (1 - leave));
    g.save();
    g.translate(lamp.x, lamp.y);
    g.rotate(t * 0.25);
    g.scale(unit, unit);
    g.lineJoin = "round";
    g.globalCompositeOperation = "lighter";
    // 只描边不填色：霓虹线一圈推着一圈往外荡，最外面那圈还在长
    const age = smooth(span(t, 0, OPEN)) * STEPS;
    [...s.layers, { points: live, born: age }].forEach(({ points, born }, k, all) => {
      const fresh = Math.max(0, 1 - (age - born) / FADE) * (1 - leave);
      if (fresh <= 0) return;
      trace(g, points);
      const last = k === all.length - 1;
      g.strokeStyle = colors[last ? 1 % colors.length : k % colors.length];
      if (last)
        for (const [width, alpha] of [[14, 0.08], [7, 0.16]]) {
          g.globalAlpha = alpha * fresh;
          g.lineWidth = width / unit;
          g.stroke();
        }
      g.globalAlpha = fresh * fresh;
      g.lineWidth = (last ? 2.4 : 1.4) / unit;
      g.stroke();
    });
    g.restore();
    // 灯开在花心，压在最上面
    const image = stage.images.get(show.item.key);
    if (image && show.open > 0) {
      const r = lamp.r * show.open;
      g.globalAlpha = 1;
      g.drawImage(image, lamp.x - r * 1.09, lamp.y - r * 1.09, r * 2.18, r * 2.18);
    }
    g.globalAlpha = 1;
  },
  end(stage, show) {
    show.open = 1;
    show.coral = null;
  },
};

// 过每两点的中点画曲线，褶皱才圆润
function trace(g, points) {
  const n = points.length;
  g.beginPath();
  g.moveTo((points[n - 2] + points[0]) / 2, (points[n - 1] + points[1]) / 2);
  for (let i = 0; i < n; i += 2) {
    const [x, y] = [points[i], points[i + 1]];
    g.quadraticCurveTo(x, y, (x + points[(i + 2) % n]) / 2, (y + points[(i + 3) % n]) / 2);
  }
  g.closePath();
}
