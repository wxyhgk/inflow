import { createNoise3D } from "../town/noise.js";
import { rng } from "../town/random.js";
import { SIDES } from "../town/kinds.js";
import { START } from "./layout.js";
import { field, height, share } from "../town/ground.js";

// 小星球的地面：一个切细的二十面体。房子和路经过的地方是陆地，别处露出零星的小岛。
const FINE = 6;

export class Ground {
  // fine：切几次。远处的小星球切粗一点
  constructor(seed, fine = FINE) {
    const { points, index } = sphere(fine);
    const noise = createNoise3D(rng(seed + 77));
    Object.assign(this, { points, index });
    this.count = points.length / 3;
    this.verts = new Float32Array(this.count * 7);
    this.sum = new Float32Array(this.count);
    this.base = new Float32Array(this.count);
    this.wave = new Float32Array(this.count);
    this.isle = new Float32Array(this.count);
    this.tints = new Float32Array(this.count * 3); // 草色：离哪块大陆近就是谁的
    this.near = new Float32Array(this.count);
    for (let k = 0; k < this.count; k++) {
      const [x, y, z] = points.subarray(k * 3, k * 3 + 3);
      this.wave[k] = noise(x * 3.1, y * 3.1, z * 3.1) * 0.7 + noise(x * 7, y * 7, z * 7) * 0.3;
      this.isle[k] = noise(x * 1.7 + 5, y * 1.7, z * 1.7) + this.wave[k] * 0.12;
    }
  }

  // 一面是什么草色；没有就用平常的
  tone(side) {
    return SIDES[side].grass;
  }

  // 一件事也没有时的地
  bare({ spots }) {
    if (!spots.length) this.stamp(this.base, { x: START[0], y: START[1], z: START[2] }, 1.05, 1);
  }

  // 第 i 件事带来的地，和连过去的地峡
  lay(sum, { spots, branches, nodes }, i, grown) {
    this.stamp(sum, spots[i], 0.78, grown);
    this.road(sum, branches[i], nodes, Math.min(1, grown));
  }

  update(plan, fresh = NaN, grown = 1) {
    const { spots, radius } = plan;
    const key = `${spots.length}/${fresh}/${radius}`;
    const settled = spots.length - (fresh === fresh ? 1 : 0); // 不算正在长的
    if (key !== this.key && this.radius === radius && settled && (settled === this.settled || (settled === this.settled + 1 && this.fresh === settled - 1))) {
      // 只多了一件：别处不重算
      if (settled !== this.settled) this.lay(this.base, plan, settled - 1, 1);
      Object.assign(this, { key, settled, fresh });
      this.paint(spots, spots.length - 1);
    } else if (key !== this.key) {
      Object.assign(this, { key, settled, fresh, radius });
      for (let k = 0; k < this.count; k++) this.base[k] = share((this.isle[k] - 0.62) * Math.min(3, radius) - Math.max(0, 3.4 - radius) * 0.6);
      this.paint(spots);
      this.bare(plan);
      spots.forEach((_, i) => i !== fresh && this.lay(this.base, plan, i, 1));
    } else if (this.grown === grown) return false;
    this.grown = grown;
    this.sum.set(this.base);
    if (grown > 0.02 && spots[fresh]) this.lay(this.sum, plan, fresh, grown);
    this.shape();
    return true;
  }

  paint(spots, from = 0) {
    const { points, near, tints, count } = this;
    if (!from) near.fill(-2);
    if (!spots.length) tints.set(points.map((_, k) => SIDES[4].grass[k % 3]));
    for (const { x, y, z, side } of spots.slice(from)) {
      const grass = this.tone(side);
      if (!grass) continue;
      for (let k = 0, at = 0; k < count; k++, at += 3) {
        const d = points[at] * x + points[at + 1] * y + points[at + 2] * z;
        if (d <= near[k]) continue;
        near[k] = d;
        [tints[at], tints[at + 1], tints[at + 2]] = grass;
      }
    }
  }

  // 同一面的两处之间连着一条地峡；隔着海的不连
  road(sum, { path, sea }, nodes, grown) {
    if (sea) return;
    const gap = Math.max(1, Math.round(0.55 / this.radius / 0.03));
    for (let i = gap; i < path.length * grown - 1; i += gap) this.stamp(sum, nodes[path[i]], 0.5, 1, 0.5);
  }

  stamp(sum, { x, y, z }, r, grown, weight = 1) {
    const { points, radius } = this;
    const reach = Math.cos(Math.min(Math.PI, (r + 2.4) / radius));
    for (let k = 0, at = 0; k < this.count; k++, at += 3) {
      const d = points[at] * x + points[at + 1] * y + points[at + 2] * z;
      if (d > reach) sum[k] += share(r * grown - Math.acos(Math.min(1, d)) * radius) * Math.min(1, grown) * weight;
    }
  }

  shape() {
    const { verts, sum, wave, points, index, radius } = this;
    for (let k = 0; k < this.count; k++) {
      const f = Math.max(-4, field(sum[k])) + wave[k] * 0.11 + 0.03;
      const r = radius + height(f);
      const at = k * 7;
      for (let i = 0; i < 3; i++) verts[at + i] = points[k * 3 + i] * r;
      verts[at + 3] = verts[at + 4] = verts[at + 5] = 0;
      verts[at + 6] = f;
    }
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i] * 7, index[i + 1] * 7, index[i + 2] * 7];
      const ux = verts[b] - verts[a], uy = verts[b + 1] - verts[a + 1], uz = verts[b + 2] - verts[a + 2];
      const vx = verts[c] - verts[a], vy = verts[c + 1] - verts[a + 1], vz = verts[c + 2] - verts[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const at of [a, b, c]) {
        verts[at + 3] += nx;
        verts[at + 4] += ny;
        verts[at + 5] += nz;
      }
    }
    for (let at = 0; at < verts.length; at += 7) {
      const long = Math.hypot(verts[at + 3], verts[at + 4], verts[at + 5]) || 1;
      verts[at + 3] /= long;
      verts[at + 4] /= long;
      verts[at + 5] /= long;
    }
  }
}

function sphere(fine) {
  const t = (1 + Math.sqrt(5)) / 2;
  const points = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(unit);
  let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let i = 0; i < fine; i++) {
    const seen = new Map();
    const middle = (a, b) => {
      const key = a < b ? a * 1e6 + b : b * 1e6 + a;
      if (!seen.has(key)) seen.set(key, points.push(unit(points[a].map((k, j) => k + points[b][j]))) - 1);
      return seen.get(key);
    };
    faces = faces.flatMap(([a, b, c]) => {
      const [p, q, r] = [middle(a, b), middle(b, c), middle(c, a)];
      return [[a, p, r], [b, q, p], [c, r, q], [p, q, r]];
    });
  }
  return { points: Float32Array.from(points.flat()), index: Uint32Array.from(faces.flat()) };
}

function unit(v) {
  const long = Math.hypot(...v);
  return v.map((k) => k / long);
}
