import { clamp, glow, smooth, span } from "../draw.js";

const SWAP = 0.7; // 换一幅画用的秒数

// 每件事一盏灯。正在上演的那一盏随 show.open 打开。
export const lamps = {
  id: "lamps",
  draw(stage, g) {
    stage.items.forEach((item, index) => lamp(stage, g, item, index, 1));
    if (stage.show) lamp(stage, g, stage.show.item, stage.items.length, stage.show.open);
  },
};

function lamp(stage, g, item, index, open) {
  const faces = open > 0 ? facesOf(stage, item) : [];
  if (!faces.length) return;
  const { x, y, top, swing } = stage.lampAt(index);
  const r = stage.lamp * stage.size * open * (stage.hover === item.id ? 1.5 : 1);
  const beat = stage.still ? 1 : 0.86 + 0.14 * Math.sin(stage.time * 1.6 + index * 2.3);
  if (stage.form.hang) {
    g.strokeStyle = stage.colors.line;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(top.x, top.y);
    g.lineTo(x, y);
    g.stroke();
  }
  glow(stage, g, x, y, r * 2.6, 0.55 * beat * clamp(open));
  g.save();
  g.translate(x, y);
  g.rotate(-swing);
  for (const [image, alpha] of faces) {
    g.globalAlpha = alpha;
    g.drawImage(image, -r * 1.09, -r * 1.09, r * 2.18, r * 2.18);
  }
  g.restore();
}

// 平时一幅画；图标换过时，新的在旧的上面淡入。新的还没画好就先留着旧的。
function facesOf(stage, item) {
  const image = stage.images.get(item.key);
  const fade = stage.fading.get(item.id);
  const old = fade && stage.images.get(fade.key);
  if (!old) return image ? [[image, 1]] : [];
  if (!image) return [[old, 1]];
  fade.at ??= stage.time;
  const p = span(stage.time, fade.at, fade.at + SWAP);
  if (p === 1) stage.fading.delete(item.id);
  return [[old, 1], [image, smooth(p)]];
}
