import { pixelAt } from "../town/camera.js";
import { TownStage } from "../town/stage.js";
import { neighbourAt } from "./galaxy.js";
import { Orbit } from "./orbit.js";
import { STOPS, view } from "./view.js";

// 从银河到一件事，是同一个画面、同一个镜头。在地图引擎上换掉镜头，加上四个停靠点，和越往外越深的天。
const smooth = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

const HOME = {}; // 自己那颗星球

export class WorldStage extends TownStage {
  // onLevel(第几个停靠点)：走到了哪一层，页面上的加减号跟着变
  constructor(canvas, { onSky, onLevel, ...options }) {
    let self;
    super(canvas, { ...options, onSky: () => self?.tint(true) });
    self = this;
    Object.assign(this, { onTint: onSky, onLevel });
  }

  // 星球多大、屏幕多大，镜头要知道
  fit() {
    if (this.camera) Object.assign(this.camera, { radius: this.layout.radius, span: view.span(this) });
  }

  settle() {
    super.settle();
    this.fit();
  }

  // 页面上的字只在整颗星球那一层；走近、走远以后它们收起来了，画面用满
  arrange() {
    const { w, h, wide, taken } = this;
    const [top, bottom] = [wide ? h * 0.1 : h * 0.16, taken?.foot ?? h * 0.94];
    this.open = { rx: w / 2, ry: (bottom - top) / 2 };
    this.fit();
    super.arrange();
    this.aims = [{ ...this.aim }, { x: w / 2, y: (top + bottom) / 2 }];
    this.settleAim();
  }

  settleAim() {
    if (this.aims) this.aim = this.aims[Number(Boolean(this.near))];
  }

  frameAll(now) {
    this.camera ??= new Orbit(view.home(this), this.layout.radius);
    this.fit();
    super.frameAll(now);
    this.camera.fly(this.camera.goal);
  }

  // 引擎别处直接改 camera.goal 的，都是自己飞过去；手上拖着、滚着的才跟手
  look(id) {
    this.camera.fly(this.camera.goal);
    return super.look(id);
  }

  visit(area) {
    if (area === HOME) return this.frameAll();
    super.visit(area);
    this.camera.fly(this.camera.goal);
  }

  play(item, from) {
    super.play(item, from);
    this.camera.fly(this.camera.goal);
  }

  setItems(items) {
    const { goal } = this.camera;
    const fresh = super.setItems(items);
    if (this.camera.goal !== goal) this.camera.fly(this.camera.goal);
    return fresh;
  }

  // ---------- 远近 ----------

  stops() {
    return [view.farthest(this), view.home(this).dist, view.region(this), view.closest(this)];
  }

  stop() {
    const at = Math.log(this.camera.goal.dist);
    const far = this.stops().map((dist) => Math.abs(Math.log(dist) - at));
    return far.indexOf(Math.min(...far));
  }

  // 往里或往外走一站
  travel(way) {
    this.forget();
    const stops = this.stops();
    const to = Math.min(STOPS.length - 1, Math.max(0, this.stop() + (way === "in" ? 1 : -1)));
    this.leave = Infinity;
    if (to === 1) return this.frameAll();
    const { goal } = this.camera;
    const spot = to > 1 && (view.nearest(this, goal) ?? this.layout.start);
    this.camera.fly(spot ? view.over(this, spot, stops[to]) : { ...goal, dist: stops[to], lift: 0 });
    this.wake();
  }

  // 放大 by 倍。手指底下的那一点一直在手指底下；拉到最近时，停在那件事面前
  zoom(by, x = this.middle.x, y = this.middle.y, now) {
    this.forget();
    const { camera } = this;
    const [most, , , least] = this.stops();
    const goal = camera.goal;
    const at = goal.dist;
    const dist = Math.min(most, Math.max(least, at / by));
    const way = this.edge.push(by, by > 1 ? at <= least : at >= most, now);
    this.leave = Infinity;
    camera.hand();
    if (dist !== at) {
      const held = this.touch(goal, x, y);
      goal.dist = dist;
      view.bound(this, goal);
      for (let i = 0; held && i < 3; i++) {
        const p = camera.project(held, this.see(goal));
        const unit = pixelAt(dist, this.h);
        view.drag(this, goal, (x - p.x) * unit * 0.8, (y - p.y) * unit * 0.8);
        view.bound(this, goal);
      }
      if (by > 1 && dist === least) {
        const spot = view.nearest(this, goal);
        if (spot) camera.fly(view.over(this, spot, least));
      }
    }
    this.wake();
    if (way) this.onEdge?.(way, x, y);
  }

  // 一走远近，刚才指着的就不算了，名字不留在画面上
  forget() {
    this.hover = this.pointed = null;
  }

  see(pose) {
    return this.camera.see(pose, this.w, this.h, this.middle);
  }

  // 屏幕上的一点，落在星球表面的哪里；没碰到就是 null
  touch(pose, x, y) {
    const { eye, right, up, back, w, h, scale } = this.see(pose);
    const [a, b] = [(x - this.middle.x) / scale, (this.middle.y - y) / scale];
    const d = back.map((k, i) => right[i] * a + up[i] * b - k);
    const long = Math.hypot(...d);
    const dot = (eye[0] * d[0] + eye[1] * d[1] + eye[2] * d[2]) / long;
    const r = this.layout.radius + pose.lift;
    const left = dot * dot - (eye[0] ** 2 + eye[1] ** 2 + eye[2] ** 2 - r * r);
    if (left < 0 || !w || !h) return null;
    const t = -dot - Math.sqrt(left);
    return t > 0 ? eye.map((k, i) => k + (d[i] / long) * t) : null;
  }

  // 在银河里，指着的是一颗星球：别人的，或者自己的
  point(x, y) {
    if (!(this.space > 0.55)) return super.point(x, y);
    this.hover = null;
    const was = this.pointed;
    this.pointed = this.show || this.holding || this.moved >= 6 ? null : neighbourAt(this, x, y);
    if (was !== this.pointed) this.wake(0.4);
    if (this.pointed) return { neighbour: this.pointed };
    const { k } = this.camera.project([0, 0, 0]);
    return Math.hypot(x - this.middle.x, y - this.middle.y) < Math.max(28, k * this.layout.radius) ? { area: HOME } : null;
  }

  // ---------- 每一帧 ----------

  step(dt) {
    if (this.camera) {
      const [far, home] = [Math.log(view.farthest(this)), Math.log(view.home(this).dist * 1.12)];
      this.space = smooth((Math.log(this.camera.now.dist) - home) / (far * 0.94 + home * 0.06 - home));
      this.tint();
      const level = this.stop();
      if (level !== this.was) this.onLevel?.((this.was = level));
    }
    super.step(dt);
    this.settleAim();
  }

  // 天色和离得多远合在一起告诉页面：越往外，天越深，星星越多
  tint(now) {
    if (!now && Math.abs((this.painted ?? 0) - this.space) < 0.004) return;
    this.painted = this.space ?? 0;
    const { night, warm, turn, rain, snow } = this.sky;
    const here = 1 - this.painted;
    this.onTint?.({ night: 1 - (1 - night) * here, warm: warm * here, turn, rain: rain * here, snow: snow * here });
  }
}
