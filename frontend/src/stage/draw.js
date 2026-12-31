// 各层、各幕共用的算式和笔法。
export const TAU = Math.PI * 2;
export const clamp = (x) => Math.min(1, Math.max(0, x));
export const span = (t, from, to) => clamp((t - from) / (to - from));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const outBack = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

// 一团柔光，r 是半径
export function glow(stage, g, x, y, r, alpha = 1) {
  g.globalCompositeOperation = "lighter";
  g.globalAlpha = alpha;
  g.drawImage(stage.glow, x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
}

// 这件事的景象图，scale 1 是完整大小
export function picture(stage, g, show, scale, alpha) {
  const image = stage.images.get(show.item.key);
  if (!image || alpha <= 0) return;
  const { x, y } = stage.focus;
  const size = stage.picture * scale * 1.09;
  glow(stage, g, x, y, size * 1.15, alpha * 0.75);
  g.globalAlpha = alpha;
  g.drawImage(image, x - size / 2, y - size / 2, size, size);
  g.globalAlpha = 1;
}

export function burst(stage, x, y, count, speed) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * TAU;
    const v = speed * (0.25 + Math.random() * 0.75);
    stage.sparks.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, life: 0, end: 0.6 + Math.random() * 1.1 });
  }
}

export function ring(stage, x, y, reach, flat = 1) {
  stage.rings.push({ x, y, reach, flat, born: stage.time });
}
