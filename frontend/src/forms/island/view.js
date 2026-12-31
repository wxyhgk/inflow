import { distanceFor } from "../town/camera.js";
import { TOWARD } from "./layout.js";

// 小镇的镜头和天光
const YAW = Math.atan2(TOWARD[1], TOWARD[0]);

export const view = {
  home(stage) {
    const { h, layout, room } = stage;
    const { x, y, r } = layout.bounds;
    const reach = Math.max(4.3, r + 0.35) * (stage.harbour?.length ? 1.16 : 1); // 刚开始的小岛别顶满画面；有邻岛时让桥露出来
    const dist = Math.max(distanceFor(reach, Math.min(room.rx, h * 0.62), h), distanceFor(reach * 0.8, room.ry, h));
    return { x, y, z: 0, yaw: YAW, pitch: 0.7, dist };
  },
  // 最远能看到所有的岛
  farthest(stage) {
    const { dist } = view.home(stage);
    const { bounds, harbour = [] } = stage.layout ? { bounds: stage.layout.bounds, harbour: stage.harbour ?? [] } : {};
    const wide = Math.max(bounds.r, ...harbour.map((n) => Math.hypot(n.x - bounds.x, n.y - bounds.y) + n.r));
    return Math.max(dist * 1.15, dist * (wide / bounds.r));
  },
  // 走进一片地
  area(stage, { x, y, r }) {
    const home = view.home(stage);
    const fit = Math.max(distanceFor(r, stage.room.rx, stage.h), distanceFor(r * 0.75, stage.room.ry, stage.h));
    return { ...home, x, y, dist: Math.min(home.dist * 0.8, Math.max(view.closest(), fit)) };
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
    const most = Math.max(stage.layout.radius, ...(stage.harbour ?? []).map((n) => Math.hypot(n.x, n.y)));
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
