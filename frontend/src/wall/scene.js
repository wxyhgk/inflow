import { bounce, chance, glow, ground, lampsIn, RIPPLE_SPEED, walker } from "./world.js";

// 从最左边的清晨走到最右边的深夜。换画面只要换掉这个文件。
const SKY = [[0, "#ffb48c"], [0.13, "#ffe3a3"], [0.3, "#86e0dc"], [0.45, "#b9c3f7"], [0.6, "#ff94a8"], [0.78, "#7454d0"], [1, "#121a4a"]];
const FAR = [[0, "#f58f86"], [0.13, "#f2b56b"], [0.3, "#43b7ad"], [0.45, "#7f8be0"], [0.6, "#dd6592"], [0.78, "#4e3aa8"], [1, "#0e1540"]];
const NEAR = [[0, "#2a6f9e"], [0.3, "#14806f"], [0.45, "#3b4a9c"], [0.6, "#82306a"], [0.78, "#2f2470"], [1, "#080d2c"]];
const LAMP = 6.2;

function across(ctx, stops, slot, width, s) {
  const fill = ctx.createLinearGradient(-slot.x * s, 0, (width - slot.x) * s, 0);
  for (const [at, color] of stops) fill.addColorStop(at, color);
  return fill;
}

function halo(ctx, x, y, r, color, alpha) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, `rgb(${color} / ${alpha})`);
  light.addColorStop(1, `rgb(${color} / 0)`);
  ctx.fillStyle = light;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

const at = (slot, s, h) => ({ X: (x) => (x - slot.x) * s, Y: (y) => h - (y - slot.lift) * s });

// 不动的部分只画一次。
// tall：整个世界有多高；一排时不写，天空按每块屏自己的高矮画。floors：上面几层浮在空中的山坡。
export function paintBackdrop(ctx, { w, h, slot, width, seed, tall, floors = [], sun, moon }) {
  const s = 1 / slot.mm;
  const { X, Y } = at(slot, s, h);
  ctx.fillStyle = across(ctx, SKY, slot, width, s);
  ctx.fillRect(0, 0, w, h);
  const air = tall ? ctx.createLinearGradient(0, Y(tall), 0, Y(0)) : ctx.createLinearGradient(0, 0, 0, h);
  air.addColorStop(0, "rgb(16 20 64 / 0.38)");
  air.addColorStop(0.6, "rgb(16 20 64 / 0)");
  air.addColorStop(1, "rgb(255 236 200 / 0.3)");
  ctx.fillStyle = air;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 260; i++) {
    const x = width * (0.52 + 0.48 * Math.sqrt(chance(seed, i + 2000)));
    ctx.fillStyle = `rgb(255 250 230 / ${0.75 * chance(seed, i + 4000) * Math.min(1, (x / width - 0.52) * 4)})`;
    ctx.beginPath();
    ctx.arc(X(x), Y(55 + chance(seed, i + 3000) * Math.max(190, (tall ?? 0) - 60)), (0.15 + chance(seed, i + 5000) * 0.3) * s, 0, 7);
    ctx.fill();
  }
  for (const [x, y, r, color, soft] of [[...(sun ?? [width * 0.1, 62]), 9, "255 244 214", 34], [...(moon ?? [width * 0.9, 112]), 7, "255 246 220", 26]]) {
    halo(ctx, X(x), Y(y), soft * s, color, 0.55);
    ctx.fillStyle = `rgb(${color})`;
    ctx.beginPath();
    ctx.arc(X(x), Y(y), r * s, 0, 7);
    ctx.fill();
  }

  const hills = [[FAR, 0.45, 21, 1.6], [FAR, 0.9, 10, 1.25], [NEAR, 1, 0, 1]];
  hills.forEach(([color, alpha, up, wave], layer) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = across(ctx, color, slot, width, s);
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let px = 0; px <= w + 4; px += 4) {
      const x = slot.x + px / s;
      const roll = layer < 2 ? 5 * wave * Math.sin(x / (29 * wave) + layer * 2.1 + chance(seed, 7) * 6) : 0;
      ctx.lineTo(px, Y(ground(x, width, seed) + up + roll));
    }
    ctx.lineTo(w + 4, h);
    ctx.fill();
  });
  // 浮着的山坡：底下留一道天，和下面那块屏的天接上
  for (const { base, from, to } of floors) {
    const [a, b] = [from - 40, to + 40];
    for (const [color, alpha, up] of [[FAR, 0.9, 10], [NEAR, 1, 0]]) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = across(ctx, color, slot, width, s);
      ctx.beginPath();
      for (let x = a; x <= b; x += 1.5) ctx.lineTo(X(x), Y(base + ground(x, width, seed) + up + (up ? 5 * Math.sin(x / 29 + 2 + chance(seed, 7) * 6) : 0)));
      for (let x = b; x >= a; x -= 1.5) ctx.lineTo(X(x), Y(base + 12 + 3 * Math.sin(x / 19 + 1) + 1.5 * Math.sin(x / 8)));
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function person(ctx, x, y, s, walked, still) {
  const swing = still ? 0.35 : Math.sin(walked * 0.62);
  const lift = still ? 0 : Math.abs(Math.cos(walked * 0.62)) * 0.5;
  ctx.save();
  ctx.translate(x, y - lift * s);
  ctx.scale(s, s);
  ctx.lineCap = "round";
  ctx.strokeStyle = "#1b1f3f";
  ctx.lineWidth = 1.5;
  for (const side of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(swing * side * 2.3, -0.4 + lift);
    ctx.stroke();
  }
  ctx.fillStyle = "#ff5c57";
  ctx.beginPath();
  ctx.moveTo(-1.3, -11);
  ctx.quadraticCurveTo(0, -12.2, 1.3, -11);
  ctx.quadraticCurveTo(3, -7, 3, -4.4);
  ctx.quadraticCurveTo(0, -3.5, -3, -4.4);
  ctx.quadraticCurveTo(-3, -7, -1.3, -11);
  ctx.fill();
  ctx.strokeStyle = "#e04848";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(1, -9.8);
  ctx.lineTo(4.4, -8.6 - swing * 0.3);
  ctx.stroke();
  ctx.fillStyle = "#1b1f3f";
  ctx.beginPath();
  ctx.arc(0.2, -13.4, 2, 0, 7);
  ctx.fill();
  ctx.restore();
  return [x + 4.6 * s, y - (6.8 + lift + swing * 0.3) * s];
}

// 从一块屏飘到下一块屏时抓着的气球
function balloon(ctx, x, foot, s) {
  const [top, r] = [foot - 33 * s, 6.4 * s];
  ctx.strokeStyle = "#fff3cf";
  ctx.lineWidth = 0.5 * s;
  ctx.beginPath();
  ctx.moveTo(x + 1.5 * s, foot - 10 * s);
  ctx.quadraticCurveTo(x - 1.5 * s, foot - 19 * s, x, top + r);
  ctx.stroke();
  const f = ctx.createRadialGradient(x - r * 0.35, top - r * 0.35, r * 0.1, x, top, r * 1.2);
  f.addColorStop(0, "#ffb3a6");
  f.addColorStop(1, "#ff5c57");
  ctx.fillStyle = f;
  ctx.beginPath();
  ctx.ellipse(x, top, r * 0.92, r * 1.08, 0, 0, 7);
  ctx.fill();
}

// way：一排时不写，小人从左走到右；上下摆时由它说走了多远在哪儿，见 shows/walk.js
export function paintLife(ctx, { h, slot, width, seed, t, epoch, ripple, lamps, images, still, way }) {
  const s = 1 / slot.mm;
  const { X, Y } = at(slot, s, h);
  const near = (x, reach) => x > slot.x - reach && x < slot.x + slot.width + reach;
  const hop = (x) => (still ? 0 : bounce(t, ripple, x));

  if (ripple && !still) {
    const reach = ((t - ripple.at) / 1000) * RIPPLE_SPEED;
    const alpha = 0.7 * Math.max(0, 1 - reach / (width + 60));
    for (const x of reach > 0 && alpha > 0 ? [ripple.x - reach, ripple.x + reach] : []) {
      if (near(x, 30)) halo(ctx, X(x), Y(ground(x, width, seed)), 26 * s, "255 226 160", alpha);
    }
  }

  for (const lamp of lamps) {
    if (!near(lamp.x, 30)) continue;
    const light = Math.max(glow(t, epoch, way?.long ?? width, lamp.at ?? lamp.x), Math.min(1, Math.abs(hop(lamp.x)) / 3));
    const x = X(lamp.x);
    const y = Y(lamp.y + hop(lamp.x) + (still ? 0 : Math.sin(t / 1800 + lamp.phase) * 1.1));
    if (light > 0.02) halo(ctx, x, y, LAMP * 3.4 * s, "255 214 130", 0.75 * light);
    const image = images.get(lamp.key);
    const r = LAMP * s * (0.86 + 0.14 * light + Math.abs(hop(lamp.x)) * 0.02);
    ctx.globalAlpha = 0.42 + 0.58 * light;
    if (image) ctx.drawImage(image, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }

  const { x: far, walked } = walker(t, epoch, way?.long ?? width);
  const { x, y, dir = 1, fly = 0 } = way ? way.at(far) : { x: far, y: ground(far, width, seed) };
  if (near(x, 40)) {
    const foot = Y(y + Math.max(0, hop(x)) * (1 - fly));
    if (fly) balloon(ctx, X(x), foot, s * fly);
    if (dir < 0) {
      ctx.save();
      ctx.translate(2 * X(x), 0);
      ctx.scale(-1, 1);
    }
    const [lx, ly] = person(ctx, X(x), foot, s, walked, still);
    halo(ctx, lx, ly, 17 * s, "255 214 130", 0.8);
    person(ctx, X(x), foot, s, walked, still); // 光铺在身后，人再描一遍才清楚
    ctx.fillStyle = "#fff3cf";
    ctx.beginPath();
    ctx.arc(lx, ly, 1.3 * s, 0, 7);
    ctx.fill();
    if (dir < 0) ctx.restore();
  }
}

export { lampsIn };
