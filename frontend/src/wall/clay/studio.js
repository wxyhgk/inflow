import { C, HAIR, lit, TINTS } from "./colors.js";
import { BASE, BOX, figure, modelOf, MODELS, U } from "./models.js";

const MM = 19; // 一格是多少毫米

// 每件东西只画一次，存成图，之后每一帧只贴图。dense 是一毫米有多少个像素点。
export function studio(dense, images) {
  const fine = Math.min(2.2, Math.max(0.5, (MM * dense) / U));
  const kept = new Map();

  function sprite(key, paint) {
    if (key && kept.has(key)) return kept.get(key);
    const canvas = document.createElement("canvas");
    canvas.width = BOX[0] * U * fine;
    canvas.height = BOX[1] * U * fine;
    const c = canvas.getContext("2d");
    c.scale(fine, fine);
    paint(c);
    if (key) kept.set(key, canvas);
    return canvas;
  }

  // 脚底在 (x, y)；size 是大小，squash 大于 0 是压扁
  function put(g, image, x, y, size = 1, squash = 0) {
    if (size <= 0.01) return;
    const s = MM * size;
    const [wide, tall] = [1 + squash * 0.6, 1 - squash];
    g.drawImage(image, x - BASE[0] * s * wide, y - BASE[1] * s * tall, BOX[0] * s * wide, BOX[1] * s * tall);
  }

  return {
    model: (g, name, x, y, size, squash) => put(g, sprite(name, MODELS[name]), x, y, size, squash),
    thing(g, icon, tint, x, y, size, squash) {
      const [key, paint] = modelOf(icon, tint, images.get(icon));
      put(g, sprite(key, paint), x, y, size, squash);
    },
    person(g, tint, x, y, size, squash) {
      const shirt = TINTS[tint % TINTS.length];
      put(g, sprite(`person${tint}`, (c) => figure(c, shirt, HAIR[tint % HAIR.length])), x, y, size, squash);
    },
  };
}

// 插在东西旁边的小旗，说它是谁送的
export function flag(g, x, y, tint, k) {
  if (k <= 0.02) return;
  g.strokeStyle = C.white;
  g.lineWidth = 1.1;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - 12 * k);
  g.stroke();
  g.fillStyle = TINTS[tint % TINTS.length];
  g.beginPath();
  g.moveTo(x, y - 12 * k);
  g.lineTo(x + 7.4 * k, y - 9.4 * k);
  g.lineTo(x, y - 6.8 * k);
  g.fill();
}

// 打包盒，颜色是做这道菜的人的。lid 从 0（盖子还在天上）到 1（盖好）
export function lunchbox(g, x, y, tint, k, lid) {
  if (k <= 0.01) return;
  const color = TINTS[tint % TINTS.length];
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  const pill = (px, py, w, h, r, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(px, py, w, h, r);
    g.fill();
  };
  pill(-8, -9, 16, 10, 2.6, lit(color, 0.5));
  pill(-7.4, -9.6, 14.8, 3, 1.5, lit(color, 0.75));
  if (lid > 0) {
    g.translate(0, -10 - 13 * (1 - lid));
    g.rotate((1 - lid) * -0.5);
    g.globalAlpha = Math.min(1, lid * 4);
    pill(-9.2, -3, 18.4, 5.4, 2.6, color);
    pill(-3, -5, 6, 2.6, 1.3, lit(color, 0.4));
  }
  g.restore();
}
