// 差分生长：一圈绳子不断长长，又不许自己碰到自己，只好起褶，长成珊瑚。
// 力的配方（惯性、相邻弹簧、排斥、向邻居中点靠拢）取自
// adrianton3/differential-growth b512570（MIT，Adrian Toncean，全文见 lab/licenses/differential-growth.txt）。
// 改动：首尾相接成环；去掉沿绳移动的「热点」；改用定长数组和网格查邻居；随机源固定；在最长的一段上插新点，花瓣才匀。
const RADIUS = 14;
const CELL = 38;

export class Ruffle {
  constructor(random, most = 620) {
    this.random = random;
    this.most = most;
    this.x = new Float32Array(most);
    this.y = new Float32Array(most);
    this.vx = new Float32Array(most);
    this.vy = new Float32Array(most);
    this.next = new Int32Array(most);
    this.prev = new Int32Array(most);
    this.count = 14;
    for (let i = 0; i < this.count; i++) {
      const angle = (i / this.count) * Math.PI * 2;
      this.x[i] = Math.cos(angle) * 30 + random();
      this.y[i] = Math.sin(angle) * 30 + random();
      this.next[i] = (i + 1) % this.count;
      this.prev[i] = (i + this.count - 1) % this.count;
    }
  }

  // 走一步，长出 more 个新点
  step(more) {
    const { x, y, vx, vy, next, prev, random } = this;
    const grid = new Map();
    for (let i = 0; i < this.count; i++) {
      const key = Math.floor(x[i] / CELL) * 4096 + Math.floor(y[i] / CELL);
      if (grid.has(key)) grid.get(key).push(i);
      else grid.set(key, [i]);
    }
    for (let i = 0; i < this.count; i++) {
      vx[i] *= 0.25;
      vy[i] *= 0.25;
      const [cx, cy] = [Math.floor(x[i] / CELL), Math.floor(y[i] / CELL)];
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++)
          for (const j of grid.get((cx + a) * 4096 + cy + b) ?? []) {
            if (j === i) continue;
            const [dx, dy] = [x[i] - x[j], y[i] - y[j]];
            const far = Math.hypot(dx, dy) || 0.01;
            const near = 1 - far / (RADIUS * 2.3);
            if (near <= 0) continue;
            vx[i] += dx * near * 0.16;
            vy[i] += dy * near * 0.16;
          }
      for (const j of [prev[i], next[i]]) {
        const [dx, dy] = [x[j] - x[i], y[j] - y[i]];
        const stretch = Math.hypot(dx, dy) / (RADIUS * 1.5) - 1;
        vx[i] += dx * stretch * 0.05;
        vy[i] += dy * stretch * 0.05;
      }
      vx[i] += ((x[prev[i]] + x[next[i]]) / 2 - x[i]) * 0.2;
      vy[i] += ((y[prev[i]] + y[next[i]]) / 2 - y[i]) * 0.2;
    }
    for (let i = 0; i < this.count; i++) {
      x[i] += vx[i];
      y[i] += vy[i];
    }
    for (let k = 0; k < more && this.count < this.most; k++) {
      let [at, longest] = [0, 0];
      for (let tries = 0; tries < 6; tries++) {
        const i = Math.floor(random() * this.count);
        const far = Math.hypot(x[i] - x[next[i]], y[i] - y[next[i]]);
        if (far > longest) [at, longest] = [i, far];
      }
      const to = next[at];
      const fresh = this.count++;
      x[fresh] = (x[at] + x[to]) / 2 + (y[at] - y[to]) * (random() - 0.5) * 0.3;
      y[fresh] = (y[at] + y[to]) / 2 - (x[at] - x[to]) * (random() - 0.5) * 0.3;
      [next[at], prev[fresh], next[fresh], prev[to]] = [fresh, at, to, fresh];
    }
  }

  // 沿环一圈的坐标 [x0, y0, x1, y1…]
  outline() {
    const points = new Float32Array(this.count * 2);
    for (let k = 0, i = 0; k < this.count; k++, i = this.next[i]) {
      points[k * 2] = this.x[i];
      points[k * 2 + 1] = this.y[i];
    }
    return points;
  }
}
