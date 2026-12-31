import { rng, seedOf } from "../algorithms/random.js";

// 天色和天气，都由数字算出来，不联网。
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// 几点钟（0 到 24）→ night 夜有多深，warm 朝霞晚霞有多浓，turn 太阳偏到哪边（-1 早上，1 傍晚）
export function skyAt(hour) {
  const up = Math.sin(((hour - 6) / 12) * Math.PI);
  return { night: 1 - smooth(-0.22, 0.12, up), warm: smooth(-0.2, 0.06, up) * (1 - smooth(0.12, 0.6, up)), turn: Math.max(-1, Math.min(1, (hour - 12) / 7)) };
}

// 某一天的天气：同一天、同一座城，天气总是同一种。冬天下雪，别的季节下雨
export function weatherOf(date, seed = 1) {
  const chance = rng(seedOf({ title: `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}/${seed}` }))();
  const winter = [11, 0, 1].includes(date.getMonth());
  return chance < (winter ? 0.3 : 0.22) ? (winter ? "snow" : "rain") : "clear";
}

const random = rng(77);
const STARS = Array.from({ length: 130 }, () => [random(), random() ** 1.5, 0.4 + random() * 1.1, random()]);
const DROPS = Array.from({ length: 170 }, () => [random(), random(), 0.6 + random() * 0.6, random() * 6.28]);

export function stars(stage, g) {
  if (stage.sky.night < 0.05) return;
  g.fillStyle = "#fff";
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
  const { rain, snow } = stage.sky;
  const { w, h, air, calm = 1 } = stage;
  if (rain > 0.02) {
    g.strokeStyle = "#d6ecff";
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
    g.fillStyle = "#fff";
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
