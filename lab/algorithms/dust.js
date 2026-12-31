// 光尘：上万个光点累加到一块浮点画布，再做色调映射。越密越亮，像长曝光。
// 思路来自分形火焰的「累加再取对数」（Draves & Reckase, 2003），代码自己写的。
const STEPS = 2048;
const TOP = 8;
const TONE = Uint8Array.from({ length: STEPS + 1 }, (_, i) => 255 * (1 - Math.exp((-i / STEPS) * TOP)));

export class Dust {
  // 画布最多 pixels 个像素，再拉伸到 w×h；光尘本来就是柔的，看不出来
  constructor(w, h, pixels = 300_000) {
    this.scale = Math.min(1, Math.sqrt(pixels / (w * h)));
    [this.w, this.h] = [w, h];
    this.cols = Math.max(4, Math.ceil(w * this.scale));
    this.rows = Math.max(4, Math.ceil(h * this.scale));
    this.light = new Float32Array(this.cols * this.rows * 3);
    this.canvas = new OffscreenCanvas(this.cols, this.rows);
    this.g = this.canvas.getContext("2d");
    this.image = this.g.createImageData(this.cols, this.rows);
    this.pixels = new Uint32Array(this.image.data.buffer);
  }

  // 在 (x, y) 加一点光，r g b 约 0..1。落在四个相邻像素上，移动时才不会闪。
  add(x, y, r, g, b) {
    const { cols, light } = this;
    const u = x * this.scale - 0.5;
    const v = y * this.scale - 0.5;
    const i = Math.floor(u);
    const j = Math.floor(v);
    if (i < 0 || j < 0 || i >= cols - 1 || j >= this.rows - 1) return;
    const fx = u - i;
    const fy = v - j;
    const at = (j * cols + i) * 3;
    const below = at + cols * 3;
    const a = (1 - fx) * (1 - fy);
    const c = fx * (1 - fy);
    const d = (1 - fx) * fy;
    const e = fx * fy;
    light[at] += r * a;
    light[at + 1] += g * a;
    light[at + 2] += b * a;
    light[at + 3] += r * c;
    light[at + 4] += g * c;
    light[at + 5] += b * c;
    light[below] += r * d;
    light[below + 1] += g * d;
    light[below + 2] += b * d;
    light[below + 3] += r * e;
    light[below + 4] += g * e;
    light[below + 5] += b * e;
  }

  // 画到 g 上，然后让光衰减到 keep 倍，留下拖尾。
  show(g, keep, alpha = 1, x = 0, y = 0) {
    const { light, pixels } = this;
    const K = STEPS / TOP;
    for (let i = 0, at = 0; i < pixels.length; i++, at += 3) {
      const r = light[at];
      const gr = light[at + 1];
      const b = light[at + 2];
      if (r + gr + b < 0.006) {
        if (pixels[i]) pixels[i] = 0;
        if (r) light[at] = light[at + 1] = light[at + 2] = 0;
        continue;
      }
      // 透明度承担亮度，背后的天光才透得过来；颜色保持原来的色相，只有非常密的地方才泛白
      const most = Math.max(r, gr, b);
      const alpha = TONE[Math.min(STEPS, (most * K) | 0)];
      const white = Math.min(0.75, Math.max(0, (most - 1.1) * 0.22));
      const hue = (255 * (1 - white)) / most;
      const base = 255 * white;
      pixels[i] = (alpha << 24) | ((b * hue + base) << 16) | ((gr * hue + base) << 8) | (r * hue + base);
      light[at] = r * keep;
      light[at + 1] = gr * keep;
      light[at + 2] = b * keep;
    }
    this.g.putImageData(this.image, 0, 0);
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = alpha;
    g.imageSmoothingQuality = "high";
    g.drawImage(this.canvas, x, y, this.w, this.h);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }
}
