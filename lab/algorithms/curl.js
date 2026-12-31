import { createNoise3D } from "./noise.js";

// 无散度的流场：对噪声取旋度（Bridson 等, 2007, Curl-Noise for Procedural Fluid Flow，按论文自己写）。
// 光点只会绕、不会堆成一团，所以像烟和水。
const COLS = 48;
const ROWS = 32;

export class CurlField {
  constructor(random, w, h, zoom = 2.6) {
    this.noise = createNoise3D(random);
    this.potential = new Float32Array((COLS + 1) * (ROWS + 1));
    [this.sx, this.sy] = [COLS / w, ROWS / h];
    this.zoom = zoom / COLS;
  }

  update(time) {
    const { noise, potential, zoom } = this;
    for (let j = 0, at = 0; j <= ROWS; j++)
      for (let i = 0; i <= COLS; i++, at++)
        potential[at] = noise(i * zoom, j * zoom, time) + 0.45 * noise(i * zoom * 2.3 + 9, j * zoom * 2.3, time * 1.6);
  }

  // 速度写进 out[0]、out[1]，大小约 0..3
  read(x, y, out) {
    const u = Math.min(COLS - 0.001, Math.max(0, x * this.sx));
    const v = Math.min(ROWS - 0.001, Math.max(0, y * this.sy));
    const i = u | 0;
    const j = v | 0;
    const at = j * (COLS + 1) + i;
    const p = this.potential;
    const a = p[at];
    const b = p[at + 1];
    const c = p[at + COLS + 1];
    const d = p[at + COLS + 2];
    const fx = u - i;
    const fy = v - j;
    out[0] = ((c - a) * (1 - fx) + (d - b) * fx) * 6;
    out[1] = -((b - a) * (1 - fy) + (d - c) * fy) * 6;
  }
}
