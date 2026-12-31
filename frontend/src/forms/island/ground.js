import { createNoise3D } from "../town/noise.js";
import { rng } from "../town/random.js";
import { field, height, share } from "../town/ground.js";
import { STYLE } from "../town/style.js";
import { grassOf, LANDS } from "./lands.js";

// 岛的地面：一张方格纸，罩住整座岛和四周的一圈海。
const part = (color) => [16, 8, 0].map((k) => ((color >> k) & 255) / 255);
const PLAIN = part(STYLE.grass[1]);
const GRASS = LANDS.map((_, i) => part(grassOf(i)));
const N = 150;
const SEA = 4.6;

export class Ground {
  constructor(seed) {
    this.noise = createNoise3D(rng(seed + 77));
    this.count = N * N;
    this.verts = new Float32Array(N * N * 7); // 位置、法线、离岸
    this.sum = new Float32Array(N * N);
    this.base = new Float32Array(N * N);
    this.wave = new Float32Array(N * N);
    this.tints = new Float32Array(N * N * 3); // 草色
    this.index = new Uint32Array((N - 1) * (N - 1) * 6);
    for (let j = 0, k = 0; j < N - 1; j++)
      for (let i = 0; i < N - 1; i++, k += 6) {
        const a = j * N + i;
        this.index.set([a, a + 1, a + N + 1, a, a + N + 1, a + N], k);
      }
  }

  // fresh 是这一刻正在长的那些圆（step 等于它的），grown 是长到几成
  update({ land, radius, shape }, fresh = NaN, grown = 1) {
    if (!shape.startsWith(this.known ?? "") && !this.known.startsWith(shape)) this.key = this.span = null; // 换了一座岛
    this.known = shape;
    const span = Math.ceil(radius + SEA);
    const key = `${land.length}/${fresh}/${span}`;
    const settled = land.length - land.filter((b) => b.step === fresh).length; // 不算正在长的
    if (key !== this.key && this.span === span && (settled === this.settled || (land.length === this.length && settled === land.length))) {
      // 只多了一件：别处不重算
      if (settled !== this.settled) land.slice(this.settled).forEach((b) => this.stamp(this.base, b, 1));
      Object.assign(this, { key, settled, length: land.length });
    } else if (key !== this.key) {
      Object.assign(this, { key, settled, length: land.length });
      this.span = span;
      this.unit = (span * 2) / (N - 1);
      this.base.fill(0);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.wave[j * N + i] = this.noise((i * this.unit - span) * 0.7, (j * this.unit - span) * 0.7, 9) * 0.16;
      land.forEach((b) => b.step !== fresh && this.stamp(this.base, b, 1));
    } else if (this.grown === grown) return false;
    this.grown = grown;
    this.sum.set(this.base);
    if (grown > 0.02) land.forEach((b) => b.step === fresh && this.stamp(this.sum, b, grown));
    this.shape();
    this.paint(land);
    return true;
  }

  // 哪片地是什么颜色，0..1 的 rgb。别的形式改这里
  tone(kind) {
    return GRASS[kind] ?? PLAIN;
  }

  // 每一点的草色：附近各块地按远近调匀。广场周围是平常的草
  paint(land) {
    if (this.painted === `${this.known}/${this.span}`) return;
    this.painted = `${this.known}/${this.span}`;
    const { tints, unit, span } = this;
    const sum = new Float32Array(N * N).fill(1e-4);
    PLAIN.forEach((v, q) => { for (let k = 0; k < N * N; k++) tints[k * 3 + q] = v * 1e-4; });
    for (const { x, y, r, kind } of land) {
      const color = this.tone(kind);
      const reach = r + 1.5;
      const from = (v) => Math.max(0, Math.ceil((v - reach + span) / unit));
      const to = (v) => Math.min(N - 1, Math.floor((v + reach + span) / unit));
      for (let j = from(y); j <= to(y); j++)
        for (let i = from(x); i <= to(x); i++) {
          const k = j * N + i;
          const w = Math.exp(-2.6 * Math.hypot(i * unit - span - x, j * unit - span - y));
          sum[k] += w;
          for (let q = 0; q < 3; q++) tints[k * 3 + q] += color[q] * w;
        }
    }
    for (let k = 0; k < N * N; k++) for (let q = 0; q < 3; q++) tints[k * 3 + q] /= sum[k];
  }

  stamp(sum, { x, y, r }, grown) {
    const reach = r + 3.2;
    const { unit, span } = this;
    const from = (v) => Math.max(0, Math.ceil((v - reach + span) / unit));
    const to = (v) => Math.min(N - 1, Math.floor((v + reach + span) / unit));
    for (let j = from(y); j <= to(y); j++)
      for (let i = from(x); i <= to(x); i++) {
        const far = Math.hypot(i * unit - span - x, j * unit - span - y);
        sum[j * N + i] += share(r * grown - far) * Math.min(1, grown);
      }
  }

  shape() {
    const { verts, sum, wave, unit, span } = this;
    for (let k = 0; k < N * N; k++) {
      const f = Math.max(-SEA, field(sum[k])) + wave[k];
      const at = k * 7;
      verts[at] = (k % N) * unit - span;
      verts[at + 1] = ((k / N) | 0) * unit - span;
      verts[at + 2] = height(f);
      verts[at + 6] = f;
    }
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const at = (j * N + i) * 7;
        const z = (a, b) => verts[(Math.min(N - 1, Math.max(0, b)) * N + Math.min(N - 1, Math.max(0, a))) * 7 + 2];
        const nx = (z(i - 1, j) - z(i + 1, j)) / (2 * unit);
        const ny = (z(i, j - 1) - z(i, j + 1)) / (2 * unit);
        const long = Math.hypot(nx, ny, 1);
        verts[at + 3] = nx / long;
        verts[at + 4] = ny / long;
        verts[at + 5] = 1 / long;
      }
  }
}
