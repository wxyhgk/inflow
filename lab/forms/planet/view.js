import { distanceFor } from "../../town/camera.js";
import { START, spot as spotAt } from "./layout.js";

// 星球的镜头和天光
export const view = {
  home(stage) {
    const { wide, w, h, layout, camera } = stage;
    const { radius, spots } = layout;
    // 小的时候别顶满画面：星球长大，看得出来
    const full = wide ? Math.min(h * 0.335, w * 0.28) : Math.min(w * 0.43, h * 0.3);
    const reach = full * Math.min(1, 0.6 + 0.4 * Math.min(1, spots.length / 60));
    const last = spots.at(-1) ?? spotAt(START);
    const pose = camera && stage.turned ? { yaw: camera.goal.yaw, pitch: camera.goal.pitch } : toward(last, 0.35, 0.45);
    return { x: 0, y: 0, z: 0, ...pose, dist: distanceFor(radius + 0.3, reach, h) };
  },
  closest: (stage) => stage.layout.radius + 8,
  drag(stage, goal, dx, dy) {
    stage.turned = true;
    const { radius } = stage.layout;
    goal.yaw -= dx / radius / Math.max(0.35, Math.cos(goal.pitch));
    goal.pitch += dy / radius;
  },
  bound(stage, goal) {
    goal.pitch = Math.max(-1.35, Math.min(1.35, goal.pitch));
  },
  focus(stage, spot, playing) {
    const home = view.home(stage);
    const to = toward(spot, playing ? 0.12 : 0, playing ? 0.5 : 0.3);
    // 走近的那一边转过去
    const { yaw } = stage.camera.goal;
    to.yaw = yaw + Math.atan2(Math.sin(to.yaw - yaw), Math.cos(to.yaw - yaw));
    return { ...home, ...to, dist: home.dist * (playing ? 0.86 : Math.min(1, Math.max(0.6, 9 / (stage.layout.radius * 4)))) };
  },
};

// 镜头转到哪儿，这个地方正好在面前；down 让它往上偏一点，看得见正面
function toward({ x, y, z }, aside, down) {
  return { yaw: Math.atan2(y, x) + aside, pitch: Math.max(-1.3, Math.min(1.3, Math.asin(z) - down)) };
}

// 太阳跟着看的人，亮面总在左上；夜里换成月亮，从右上来
export function sun({ camera, sky: { night, warm, turn } }) {
  const { right, up, back } = camera.view;
  const [a, b, c] = [(-0.6 + (turn + 0.3) * 0.5) * (1 - night) + night * 0.63, 0.6 - warm * 0.3, 0.62 - night * 0.2];
  const v = right.map((k, i) => k * a + up[i] * b + back[i] * c);
  const long = Math.hypot(...v);
  return v.map((k) => k / long);
}
