import { Camera } from "../town/camera.js";

// 绕着星球的镜头。只有一个远近（dist），别的都从它来，所以从银河到一栋楼是同一条路，中间没有接缝：
//   远：看着星球中心，正对着；近：看着地面上的一点，慢慢斜下来，看得见地平线和天
// 每个数是一根弹簧，带着速度走，半路改主意也不会顿一下。远近按倍数走，快慢才均匀。
const KEYS = ["yaw", "pitch", "dist", "lift"];
const TILT = 0.98; // 最近时斜多少（弧度）
const HAND = { stiff: 15, soft: 1 }; // 跟手
const FLY = { stiff: 4.3, soft: 0.84 }; // 自己飞过去：快到时轻轻过一点再回来
const smooth = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

// 0 是看得见整颗星球，1 是一件事面前。span = [整颗时多远, 最近时多远]，跟着屏幕大小走
export const closeness = (dist, [far, near]) => (Math.log(far) - Math.log(dist)) / (Math.log(far) - Math.log(near));

export class Orbit extends Camera {
  constructor(pose, radius, span = [radius * 7, 6]) {
    super(pose);
    Object.assign(this, { radius, span });
    this.way = HAND;
    this.speed = { yaw: 0, pitch: 0, dist: 0, lift: 0 };
  }

  jump() {
    super.jump();
    for (const key of KEYS) this.speed[key] = 0;
  }

  step(dt, still) {
    if (still) {
      const moved = KEYS.some((key) => this.now[key] !== this.goal[key]);
      this.jump();
      return moved;
    }
    const { now, goal, speed, way } = this;
    let moving = false;
    const parts = Math.max(1, Math.ceil(dt / 0.012));
    const h = dt / parts;
    for (const key of KEYS) {
      const log = key === "dist";
      const to = log ? Math.log(goal.dist) : goal[key];
      let at = log ? Math.log(now.dist) : now[key];
      for (let i = 0; i < parts; i++) {
        speed[key] += ((to - at) * way.stiff - 2 * way.soft * speed[key]) * way.stiff * h;
        at += speed[key] * h;
      }
      if (Math.abs(to - at) < 0.0004 && Math.abs(speed[key]) < 0.002) {
        now[key] = goal[key];
        speed[key] = 0;
      } else {
        now[key] = log ? Math.exp(at) : at;
        moving = true;
      }
    }
    return moving;
  }

  hand() {
    this.way = HAND;
  }

  fly(goal) {
    this.goal = goal;
    this.way = FLY;
  }

  aim({ yaw, pitch, dist, lift }) {
    const { radius, span } = this;
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const over = [cp * cy, cp * sy, sp]; // 正上方
    const north = [-sp * cy, -sp * sy, cp];
    const right = [-sy, cy, 0];
    const k = closeness(dist, span);
    const down = smooth(k * 1.5);
    const tilt = TILT * smooth(k * 1.2);
    const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
    const back = over.map((v, i) => v * c - north[i] * s);
    const up = over.map((v, i) => v * s + north[i] * c);
    const height = (radius + lift) * down;
    const eye = over.map((v, i) => v * height + back[i] * dist);
    return { back, right, up, eye, over, north, near: Math.max(0.4, Math.min(dist * 0.2, dist - radius)), far: dist + radius * 2.2 + 6 };
  }
}
