import { distanceFor } from "../../town/camera.js";
import { TOWARD } from "./layout.js";

// 小镇的镜头和天光
const YAW = Math.atan2(TOWARD[1], TOWARD[0]);

export const view = {
  home(stage) {
    const { wide, w, h, layout } = stage;
    const { x, y, r } = layout.bounds;
    const reach = Math.max(4.3, r + 0.35); // 刚开始的小岛别顶满画面
    const [rx, ry] = wide ? [Math.min(w * 0.36, h * 0.62), h * 0.36] : [w * 0.5, h * 0.27];
    const dist = Math.max(distanceFor(reach, rx, h), distanceFor(reach * 0.76, ry, h));
    return { x, y, z: 0, yaw: YAW, pitch: 0.7, dist };
  },
  closest: () => 9,
  drag(stage, goal, dx, dy) {
    const [c, s] = [Math.cos(goal.yaw), Math.sin(goal.yaw)];
    const deep = dy / Math.sin(goal.pitch);
    goal.x -= -s * dx + c * deep;
    goal.y -= c * dx + s * deep;
  },
  bound(stage, goal) {
    const far = Math.hypot(goal.x, goal.y);
    const most = stage.layout.radius;
    if (far > most) [goal.x, goal.y] = [(goal.x / far) * most, (goal.y / far) * most];
  },
  // playing：正在演，广场和新地块都要看得见
  focus(stage, spot, playing) {
    const home = view.home(stage);
    if (playing) return { ...home, x: spot.x * 0.72, y: spot.y * 0.72, dist: Math.min(home.dist, Math.max(13, home.dist * 0.58)) };
    return { ...home, x: spot.x, y: spot.y, dist: Math.min(home.dist, 15) };
  },
};

const day = [-0.62, -0.28, 0.73];
const moon = [0.5, -0.42, 0.76];
const mixed = (a, b, t) => {
  const v = a.map((k, i) => k + (b[i] - k) * t);
  const long = Math.hypot(...v);
  return v.map((k) => k / long);
};

export function sun({ sky: { night, warm, turn } }) {
  // 早上在左，傍晚转到右边，越晚越低
  const a = turn * 1.15 + 0.3;
  const [x, y] = [day[0] * Math.cos(a) - day[1] * Math.sin(a), day[0] * Math.sin(a) + day[1] * Math.cos(a)];
  return mixed([x, y, day[2] * (1 - warm * 0.5)], moon, night);
}
