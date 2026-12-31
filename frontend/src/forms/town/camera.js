// 镜头：看着 (x, y, z)，从 yaw、pitch 的方向，离 dist 远。每个数各自带惯性地跟上目标，所以拖起来是软的。
//   middle 是主体在画布上的中心（像素）。
const FOV = 0.4;
const FREE = ["x", "y", "z", "yaw", "pitch", "dist"];

export class Camera {
  constructor(pose) {
    this.now = { ...pose };
    this.goal = { ...pose };
    this.pull = 9;
  }

  // 返回还在不在动
  step(dt, still) {
    let moving = false;
    const k = still ? 1 : 1 - Math.exp(-dt * this.pull);
    for (const key of FREE) {
      const left = this.goal[key] - this.now[key];
      if (Math.abs(left) < 0.0004 * (key === "dist" ? this.goal.dist : 1)) this.now[key] = this.goal[key];
      else {
        this.now[key] += left * k;
        moving = true;
      }
    }
    return moving;
  }

  jump() {
    Object.assign(this.now, this.goal);
  }

  // 站在哪、朝哪、看得见多近到多远
  aim({ x, y, z, yaw, pitch, dist }) {
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const back = [cp * cy, cp * sy, sp]; // 从目标指向镜头
    const right = [-sy, cy, 0];
    const up = [-sp * cy, -sp * sy, cp];
    const eye = [x + back[0] * dist, y + back[1] * dist, z + back[2] * dist];
    return { back, right, up, eye, near: Math.max(0.5, dist * 0.2), far: dist * 2.4 };
  }

  lens(w, h, middle) {
    return (this.view = this.see(this.now, w, h, middle));
  }

  see(pose, w, h, middle) {
    const { back, right, up, eye, near, far } = this.aim(pose);
    const f = 1 / Math.tan(FOV / 2);
    const shift = [(middle.x / w) * 2 - 1, 1 - (middle.y / h) * 2];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const row = (v) => [v[0], v[1], v[2], -dot(v, eye)];
    const [r, u, b] = [row(right), row(up), row(back)];
    // clip = 投影 × 视角；back 方向为正，深度 = -b
    const a = (f * h) / w;
    const rows = [
      r.map((k, i) => k * a - b[i] * shift[0]),
      u.map((k, i) => k * f - b[i] * shift[1]),
      b.map((k, i) => (k * (near + far)) / (near - far) + (i === 3 ? (2 * near * far) / (near - far) : 0)),
      b.map((k) => -k),
    ];
    return { matrix: new Float32Array([0, 1, 2, 3].flatMap((c) => rows.map((m) => m[c]))), rows, right, up, back, eye, w, h, scale: (f * h) / 2 };
  }

  // 世界坐标 → 画布像素；k 是那里 1 个单位有多少像素
  project([x, y, z], { rows, w, h, scale } = this.view) {
    const [cx, cy, , cw] = rows.map((m) => m[0] * x + m[1] * y + m[2] * z + m[3]);
    return { x: ((cx / cw + 1) / 2) * w, y: ((1 - cy / cw) / 2) * h, k: scale / cw };
  }
}

// 要多远才能让半径 r 的东西占 reach 像素（半径）
export const distanceFor = (r, reach, h) => (r * h) / (2 * Math.tan(FOV / 2) * reach);
export const pixelAt = (dist, h) => (2 * Math.tan(FOV / 2) * dist) / h; // 目标处一个像素多大
