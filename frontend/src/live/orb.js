// 会随声音鼓动的圆球：一圈点连成软软的边，里面几团主题的颜色慢慢转。
// 快慢和弹性都来自主题的 motion.js（grow 是弹簧，loop 是一圈多久），颜色来自主题的 swatch。
const POINTS = 40;
const STEP = 1 / 240;

// 一个会冲过头再弹回来的数
export function springy({ stiffness, damping, time = 0.5 }, value = 0) {
  const k = stiffness ?? (2 * Math.PI / time) ** 2;
  const c = damping ?? 2 * Math.sqrt(k); // 主题没有用弹簧时，不回弹
  let speed = 0;
  let left = 0;
  return {
    get value() {
      return value;
    },
    to(goal, seconds) {
      for (left += Math.min(0.1, seconds); left >= STEP; left -= STEP) {
        speed += (k * (goal - value) - c * speed) * STEP;
        value += speed * STEP;
      }
      return value;
    },
  };
}

// 边上每个点离中心多远（1 是安静时）。turn 是转过的圈数，level 是声音大小。
export function edge(turn, level, points = POINTS) {
  const wave = (n, speed, at) => Math.sin(n * at + speed * turn * 2 * Math.PI);
  return Array.from({ length: points }, (_, i) => {
    const at = (i / points) * 2 * Math.PI;
    const soft = 0.018 * wave(2, 0.31, at) + 0.014 * wave(3, -0.23, at);
    const loud = level * (0.08 * wave(2, 1.1, at) + 0.045 * wave(3, -1.6, at) + 0.012 * wave(4, 2.3, at));
    return 1 + soft + loud + 0.2 * level;
  });
}

function trace(ctx, radii, r) {
  const spots = radii.map((far, i) => {
    const at = (i / radii.length) * 2 * Math.PI;
    return [Math.cos(at) * far * r, Math.sin(at) * far * r];
  });
  const middle = ([ax, ay], [bx, by]) => [(ax + bx) / 2, (ay + by) / 2];
  ctx.beginPath();
  ctx.moveTo(...middle(spots.at(-1), spots[0]));
  spots.forEach((spot, i) => ctx.quadraticCurveTo(...spot, ...middle(spot, spots[(i + 1) % spots.length])));
  ctx.closePath();
}

export function drawOrb(ctx, size, { turn, level, lean, colors, rim }) {
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size / 2, size / 2);
  const r = size * 0.33;
  trace(ctx, edge(turn, level), r);
  ctx.save();
  ctx.clip();
  const [first, base, ...others] = colors; // 每个主题的第二种都是亮黄，垫在底下混出来才干净
  ctx.fillStyle = base;
  ctx.fillRect(-size, -size, size * 2, size * 2);
  // lean：0 在听，1 在说。说的时候颜色转得更开
  [first, ...others].forEach((color, i, all) => {
    const at = (i / all.length + turn * (i % 2 ? 0.11 : -0.08)) * 2 * Math.PI;
    const far = r * (0.62 + 0.16 * lean + 0.12 * Math.sin(turn * 1.3 + i));
    const [x, y, wide] = [Math.cos(at) * far, Math.sin(at) * far, r * (1.05 + 0.25 * level)];
    const fill = ctx.createRadialGradient(x, y, 0, x, y, wide);
    fill.addColorStop(0, color);
    fill.addColorStop(0.25, color);
    fill.addColorStop(1, `${color}00`); // swatch 都是六位的十六进制
    ctx.fillStyle = fill;
    ctx.fillRect(-size, -size, size * 2, size * 2);
  });
  ctx.restore();
  ctx.strokeStyle = rim;
  ctx.lineWidth = r * 0.09;
  ctx.stroke();
  ctx.restore();
}
