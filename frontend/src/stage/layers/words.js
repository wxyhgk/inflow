import { smooth, span } from "../draw.js";

// 正在说的话，一个字一个字亮起来。
export const words = {
  id: "words",
  draw(stage, g) {
    if (!stage.words.length) return;
    const { size, lines, top } = lay(stage);
    g.font = `400 ${size}px ${stage.font}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    lines.forEach((line, row) => {
      line.forEach((word, col) => {
        const p = smooth(span(stage.time - word.born, 0, 0.55));
        const x = stage.w / 2 + (col - (line.length - 1) / 2) * size * 1.06;
        const y = top + (row + 0.5) * size * 1.5 + (1 - p) * 26;
        if (p < 1) {
          g.globalAlpha = (1 - p) * 0.9;
          g.drawImage(stage.glow, x - size, y - size, size * 2, size * 2);
        }
        g.globalAlpha = p;
        g.fillStyle = stage.colors.word;
        g.fillText(word.char, x, y);
      });
    });
    g.globalAlpha = 1;
  },
};

// 按整句的长度把行分匀，边说边不会重排
function lay({ w, h, wide, words, length }) {
  const size = Math.min(wide ? 52 : 30, (w * 0.86) / 9);
  const most = Math.max(6, Math.floor(Math.min(w * 0.86, 900) / (size * 1.06)));
  const per = Math.ceil(length / Math.ceil(length / most));
  const lines = [];
  for (let i = 0; i < words.length; i += per) lines.push(words.slice(i, i + per));
  return { size, lines, top: h * (wide ? 0.42 : 0.4) - (lines.length * size * 1.5) / 2 };
}
