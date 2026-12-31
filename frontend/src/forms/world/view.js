import { distanceFor, pixelAt } from "../town/camera.js";
import { HIGH } from "./layout.js";
import { closeness } from "./orbit.js";

// 四个停靠的地方：银河、整颗星球、一片地方、一件事。中间随便停。
export const STOPS = ["银河", "星球", "近处", "一件事"];
const TOP = 1.2; // 南北最多转到这么高，北永远在上面
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const facing = ({ x, y, z }) => ({ yaw: Math.atan2(y, x), pitch: Math.asin(Math.max(-1, Math.min(1, z))) });
const small = ({ rx, ry }) => Math.min(rx, ry * 1.1);

export const view = {
  home(stage) {
    const { h, layout, camera, room } = stage;
    const full = Math.min(room.ry * 0.94, room.rx * 0.98);
    const reach = full * Math.min(1, 0.84 + 0.16 * (layout.spots.length / 40));
    const dist = distanceFor(layout.radius + HIGH * 0.8, reach, h);
    const { yaw, pitch } = camera && stage.turned ? camera.goal : { yaw: layout.face, pitch: 0.12 };
    return { x: 0, y: 0, z: 0, yaw, pitch, dist, lift: 0 };
  },
  span: (stage) => [distanceFor(stage.layout.radius + HIGH * 0.8, Math.min(stage.open.ry, stage.open.rx) * 0.98, stage.h), view.closest(stage)],
  // 银河：自己的星球缩到这么小，旁边放得下别人的
  farthest: ({ h, layout, open }) => distanceFor(layout.radius, small(open) * 0.15, h),
  region: (stage) => Math.min(view.home(stage).dist * 0.62, distanceFor(2.5, small(stage.open) * 0.86, stage.h)),
  closest: (stage) => Math.min(view.region(stage) * 0.7, distanceFor(0.9, small(stage.open) * 0.62, stage.h)),

  // 地面跟着手指走；整颗星球时转得比手指快一点，银河里慢慢转
  drag(stage, goal, dx, dy) {
    stage.turned = true;
    stage.camera.hand();
    const { radius } = stage.layout;
    const near = Math.min(1, Math.max(0, closeness(goal.dist, stage.camera.span)));
    const rate = Math.min((1.5 - 0.5 * near) / (radius + goal.lift), 0.007 / pixelAt(goal.dist, stage.h));
    goal.yaw -= (dx * rate) / Math.max(0.35, Math.cos(goal.pitch));
    goal.pitch += dy * rate * (1 + 0.6 * near);
  },
  // 不在整颗星球那一层：页面上的字让开
  off: (goal, whole) => goal.dist < whole.dist * 0.86 || goal.dist > whole.dist * 1.3,
  coast: 0.3,
  // 近了以后，镜头的高低跟着底下那件事走：看云上的就升上去
  bound(stage, goal) {
    goal.pitch = Math.max(-TOP, Math.min(TOP, goal.pitch));
    const near = Math.min(1, Math.max(0, closeness(goal.dist, stage.camera.span) * 1.6));
    goal.lift = near ? ((view.nearest(stage, goal)?.lift ?? 0) + 0.3) * near : 0;
  },
  nearest({ layout }, { yaw, pitch }) {
    const c = Math.cos(pitch);
    const [x, y, z] = [c * Math.cos(yaw), c * Math.sin(yaw), Math.sin(pitch)];
    let [best, most] = [null, -2];
    for (const spot of layout.spots) {
      const dot = spot.x * x + spot.y * y + spot.z * z;
      if (dot > most) [best, most] = [spot, dot];
    }
    return best;
  },
  // 飞到某个地方的上面，走近的那一边转过去
  over(stage, spot, dist) {
    const { goal } = stage.camera;
    const to = facing(spot);
    return { x: 0, y: 0, z: 0, yaw: goal.yaw + wrap(to.yaw - goal.yaw), pitch: Math.max(-TOP, Math.min(TOP, to.pitch)), dist, lift: (spot.lift ?? 0) + 0.3 };
  },
  focus: (stage, spot, playing) => view.over(stage, spot, view.region(stage) * (playing ? 0.78 : 0.74)),
  area: (stage, area) => view.over(stage, area, view.region(stage) * 1.12),
};

// 太阳跟着看的人走，亮面总在左上；凑近时光不跟着歪。夜里换成月亮，从右上来
export function sun({ camera, sky: { night, warm, turn } }) {
  const { right, north, over } = camera.aim(camera.now);
  const [a, b, c] = [(-0.6 + (turn + 0.3) * 0.5) * (1 - night) + night * 0.63, 0.6 - warm * 0.3, 0.66 - night * 0.2];
  const v = right.map((k, i) => k * a + north[i] * b + over[i] * c);
  const long = Math.hypot(...v);
  return v.map((k) => k / long);
}

// 被星球自己挡住了没有
export function hidden(spot, { camera, layout }) {
  const { eye } = camera.view;
  const r = layout.radius;
  const far = r + (spot.lift ?? 0) + 0.3;
  const p = [spot.x * far, spot.y * far, spot.z * far];
  const d = p.map((k, i) => k - eye[i]);
  const long = Math.hypot(...d);
  const t = -(eye[0] * d[0] + eye[1] * d[1] + eye[2] * d[2]) / long; // 视线离球心最近的地方
  if (t <= 0 || t >= long) return false;
  const off = eye[0] ** 2 + eye[1] ** 2 + eye[2] ** 2 - t * t;
  return off < (r * 0.99) ** 2;
}
