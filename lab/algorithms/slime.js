// 黏菌（Physarum）：成千上万个小点各自嗅前方、左前、右前的气味，朝浓的一边转，走过又留下气味，于是自己织成一张网。
// 规则和参数范围取自 fogleman/physarum 704dda7 的 model.go / particle.go / blur.go（MIT，Michael Fogleman，
// 全文见 lab/licenses/physarum.txt）。改动：由 Go 改写成 JS、单一种群、可以喂食、碰壁掉头而不是绕到另一边。
export class Slime {
  constructor(random, cols, rows, count) {
    Object.assign(this, { random, cols, rows, count });
    this.scent = new Float32Array(cols * rows);
    this.spare = new Float32Array(cols * rows);
    this.x = new Float32Array(count);
    this.y = new Float32Array(count);
    this.a = new Float32Array(count).map(() => random() * Math.PI * 2);
  }

  smell(x, y) {
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return -1;
    return this.scent[(y | 0) * this.cols + (x | 0)];
  }

  step({ look = 7, angle = 0.5, turn = 0.5, stride = 1, drop = 0.6, keep = 0.86 } = {}) {
    const { x, y, a, scent, cols, rows, random } = this;
    for (let i = 0; i < this.count; i++) {
      const ahead = this.smell(x[i] + Math.cos(a[i]) * look, y[i] + Math.sin(a[i]) * look);
      const left = this.smell(x[i] + Math.cos(a[i] - angle) * look, y[i] + Math.sin(a[i] - angle) * look);
      const right = this.smell(x[i] + Math.cos(a[i] + angle) * look, y[i] + Math.sin(a[i] + angle) * look);
      if (ahead < left && ahead < right) a[i] += random() < 0.5 ? turn : -turn;
      else if (ahead < left || ahead < right) a[i] += left < right ? turn : -turn;
      const nx = x[i] + Math.cos(a[i]) * stride;
      const ny = y[i] + Math.sin(a[i]) * stride;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) {
        a[i] = random() * Math.PI * 2;
        continue;
      }
      x[i] = nx;
      y[i] = ny;
      scent[(ny | 0) * cols + (nx | 0)] += drop;
    }
    this.blur(keep);
  }

  // 3×3 均值，再乘 keep
  blur(keep) {
    const { scent, spare, cols, rows } = this;
    for (let j = 0; j < rows; j++) {
      const row = j * cols;
      for (let i = 1; i < cols - 1; i++) spare[row + i] = scent[row + i - 1] + scent[row + i] + scent[row + i + 1];
      spare[row] = spare[row + cols - 1] = 0;
    }
    const m = keep / 9;
    for (let at = cols; at < cols * (rows - 1); at++) scent[at] = (spare[at - cols] + spare[at] + spare[at + cols]) * m;
  }
}
