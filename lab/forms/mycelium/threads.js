import { gradient } from "../../algorithms/palette.js";
import { rng } from "../../algorithms/random.js";
import { Slime } from "../../algorithms/slime.js";

const COLS = 310;
const ROWS = 290;
const COUNT = 9000;
const VIEW = { left: -0.62, right: 0.62, top: 1.06, bottom: -0.1 }; // 形式坐标里的取景框

const col = (x) => ((x - VIEW.left) / (VIEW.right - VIEW.left)) * COLS;
const row = (y) => ((VIEW.top - y) / (VIEW.top - VIEW.bottom)) * ROWS;

// 活的菌丝。骨架上一直撒着淡淡的气味，菌丝就沿着它聚拢，又总有几缕走岔。新的一段随 show.grow 伸过去。
export const threads = {
  id: "threads",
  draw(stage, g) {
    const s = (stage.threads ??= make(stage));
    const { layout, show, still } = stage;
    if (s.layout !== layout) {
      s.layout = layout;
      if (still || !s.warm) {
        settle(s, layout);
        for (let i = 0; i < (still ? 90 : 60); i++) grow(s, stage, 1);
        s.warm = true;
        paint(s);
      }
    }
    if (!still) {
      grow(s, stage, show ? show.grow : 1);
      paint(s);
    }
    const a = stage.at({ x: VIEW.left, y: VIEW.top });
    const b = stage.at({ x: VIEW.right, y: VIEW.bottom });
    g.globalCompositeOperation = "lighter";
    g.imageSmoothingQuality = "high";
    g.drawImage(s.canvas, a.x, a.y, b.x - a.x, b.y - a.y);
    g.globalCompositeOperation = "source-over";
  },
};

function grow(s, stage, grown) {
  const { slime } = s;
  const { nodes, branches } = s.layout;
  const fresh = grown < 1 ? branches.at(-1)?.path : null;
  const hidden = fresh ? fresh[1] + grown * (fresh.length - 1) : Infinity;
  for (let i = 1; i < nodes.length; i++) {
    if (i > hidden) break; // 新的一段总在最后
    const at = (row(nodes[i].y) | 0) * COLS + (col(nodes[i].x) | 0);
    slime.scent[at] += 2.2;
  }
  for (const { tip } of branches) {
    if (tip > hidden) break;
    slime.scent[(row(nodes[tip].y) | 0) * COLS + (col(nodes[tip].x) | 0)] += 9;
  }
  // 每一步都有几个走丢的回到网上，新的分支才有菌丝可用
  const reach = Math.min(nodes.length - 1, hidden);
  for (let k = 0; k < 80; k++) {
    s.turn = (s.turn + 1) % COUNT;
    drop(s, s.turn, nodes[Math.floor(s.random() * (reach + 1))]);
  }
  slime.step();
}

function drop(s, i, node) {
  const spread = 5;
  s.slime.x[i] = Math.min(COLS - 1, Math.max(0, col(node.x) + (s.random() - 0.5) * spread));
  s.slime.y[i] = Math.min(ROWS - 1, Math.max(0, row(node.y) + (s.random() - 0.5) * spread));
}

function settle(s, { nodes }) {
  for (let i = 0; i < COUNT; i++) drop(s, i, nodes[Math.floor(s.random() * nodes.length)]);
}

// 越浓越亮；颜色随位置在五色里缓缓过渡
function paint(s) {
  const { scent } = s.slime;
  const { pixels, hue } = s;
  for (let i = 0; i < scent.length; i++) {
    const light = 1 - Math.exp(-scent[i] * 0.42);
    pixels[i] = light < 0.03 ? 0 : ((light * 235 * s.edge[i]) << 24) | hue[i];
  }
  s.g.putImageData(s.image, 0, 0);
}

function make(stage) {
  const random = rng(20);
  const canvas = new OffscreenCanvas(COLS, ROWS);
  const g = canvas.getContext("2d");
  const image = g.createImageData(COLS, ROWS);
  const colorAt = gradient(stage);
  const hue = new Uint32Array(COLS * ROWS);
  const edge = new Float32Array(COLS * ROWS); // 到边上渐渐隐去，看不出取景框
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) {
      const [r, gr, b] = colorAt(i / COLS * 0.8 + (j / ROWS) * 0.35 + 0.05);
      const inset = Math.min(i, COLS - i, j, ROWS - j) / 34;
      edge[j * COLS + i] = Math.min(1, inset) ** 1.5;
      hue[j * COLS + i] = (b << 16) | (gr << 8) | r;
    }
  return { random, canvas, g, image, hue, edge, pixels: new Uint32Array(image.data.buffer), slime: new Slime(random, COLS, ROWS, COUNT), turn: 0, warm: false };
}
