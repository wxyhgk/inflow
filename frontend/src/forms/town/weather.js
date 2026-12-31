import { rng } from "./random.js";
import { STYLE } from "./style.js";

// 夜里的星星，和下着的雨雪。天色由 lib/sky.js 算。
const random = rng(77);
const STARS = Array.from({ length: 130 }, () => [random(), random() ** 1.5, 0.4 + random() * 1.1, random()]);
const DROPS = Array.from({ length: 170 }, () => [random(), random(), 0.6 + random() * 0.6, random() * 6.28]);

export function stars(stage, g) {
  if (stage.sky.night < 0.05) return;
  g.fillStyle = STYLE.star;
  for (const [x, y, r, k] of STARS) {
    g.globalAlpha = stage.sky.night * (0.35 + 0.45 * Math.abs(Math.sin(stage.air * 0.5 + k * 6))) * (1 - y * 0.6);
    g.beginPath();
    g.arc(x * stage.w, y * stage.h * 0.8, r, 0, 6.284);
    g.fill();
  }
  g.globalAlpha = 1;
}

// calm：画面要停下来时雨雪先歇
export function fall(stage, g) {
  const here = 1 - (stage.space ?? 0); // 离开星球，雨雪就留在下面了
  const [rain, snow] = [stage.sky.rain * here, stage.sky.snow * here];
  const { w, h, air, calm = 1 } = stage;
  if (rain > 0.02) {
    g.strokeStyle = STYLE.drop;
    g.lineWidth = 1.2;
    g.lineCap = "round";
    g.globalAlpha = 0.42 * rain * calm;
    g.beginPath();
    for (const [x, y, s] of DROPS) {
      const down = ((y + air * 1.5 * s) % 1.1) * h;
      const across = ((x + 1 - down / h * 0.06) % 1) * w;
      g.moveTo(across, down);
      g.lineTo(across - 3 * s, down + 20 * s);
    }
    g.stroke();
  }
  if (snow > 0.02) {
    g.fillStyle = STYLE.star;
    g.globalAlpha = 0.85 * snow;
    g.beginPath();
    for (const [x, y, s, k] of DROPS) {
      const down = ((y + air * 0.085 * s) % 1.05) * h;
      const across = ((x + 1 + Math.sin(air * 0.6 + k) * 0.012) % 1) * w;
      g.moveTo(across + 2.6 * s, down);
      g.arc(across, down, 2.6 * s, 0, 6.284);
    }
    g.fill();
  }
  g.globalAlpha = 1;
}
