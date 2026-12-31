import { Stage } from "../../frontend/src/stage/stage.js";
import { Camera, pixelAt } from "./camera.js";
import { skyAt } from "./sky.js";

// 地图类形式用的引擎：在 Stage 上加了镜头（拖、缩放、飞过去）、地基变成楼、日夜，以及没有动静时停下来不画。
// 形式要多给两样：view = { home, drag, focus, bound }（镜头怎么摆），和 layout(count, items, seed)。
const LINGER = 7; // 最后一次动静之后，海浪再动几秒
const SLOP = 6; // 手指挪了这么多像素才算拖

export class TownStage extends Stage {
  // hour：几点钟，0 到 24。weather：clear、rain、snow。onSky({ night, warm, rain, snow }) 每次天色变了告诉页面，背景跟着变。surface：接手势的元素，默认是画布
  constructor(canvas, { seed = 1, hour = 21, weather = "clear", surface = canvas, onSky, ...options }) {
    // 房子代替了灯，主题里的灯那一层就不要了；画不了 3D 时还用灯
    const able = Boolean(document.createElement("canvas").getContext("webgl2"));
    const { look } = options;
    super(canvas, { ...options, look: able ? { ...look, layers: look.layers.filter((layer) => layer.id !== "lamps") } : look });
    Object.assign(this, { seed, hour, weather, onSky, surface, rising: new Map(), air: 0, until: 0, fingers: new Map(), moved: 0 });
    this.sky = this.wanted();
    this.settle();
    this.listen();
    this.wake();
  }

  resize() {
    super.resize();
    this.middle = this.wide ? { x: this.w * 0.6, y: this.h * 0.47 } : { x: this.w / 2, y: this.h * 0.47 };
    this.focus = { x: this.middle.x, y: this.h * 0.4 };
    if (!this.camera) return;
    this.frameAll(true);
  }

  destroy() {
    super.destroy();
    this.stopListening?.();
    this.town?.renderer.destroy();
  }

  // ---------- 清单 ----------

  setItems(items) {
    const before = new Map(this.items.map((item) => [item.id, item]));
    const fresh = super.setItems(items);
    // 遗憾做到了：楼从原来的地基上长起来
    this.items.forEach((item, step) => {
      if (before.get(item.id)?.done === false && item.done !== false && !this.still) this.rising.set(step, this.time);
    });
    this.wake();
    return fresh;
  }

  settle() {
    if (!this.seed) return super.settle();
    const { form, items, show, seed } = this;
    this.before = form.layout(items.length, items, seed);
    this.layout = show ? form.layout(items.length + 1, [...items, show.item], seed) : this.before;
    this.frameAll(!this.camera);
  }

  release(item) {
    super.release(item);
    this.wake();
  }

  play(item, from) {
    super.play(item, from);
    this.turned = true;
    if (this.show) this.camera.goal = this.form.view.focus(this, this.layout.spots.at(-1), true);
    this.wake();
  }

  finish() {
    const playing = Boolean(this.show);
    super.finish();
    if (playing) this.frameAll();
  }

  hold(length) {
    super.hold(length);
    this.wake();
  }

  // ---------- 镜头 ----------

  frameAll(now) {
    const goal = this.form.view.home(this);
    this.camera ??= new Camera(goal);
    this.camera.goal = goal;
    if (now || this.still) this.camera.jump();
    this.camera.lens(this.w, this.h, this.middle);
    this.near = 1;
    this.wake();
  }

  // 放大 by 倍，围着屏幕上的 (x, y)
  zoom(by, x = this.middle.x, y = this.middle.y) {
    const { goal } = this.camera;
    const far = this.form.view.home(this).dist;
    const dist = Math.min(far * 1.15, Math.max(this.form.view.closest(this), goal.dist / by));
    const slide = (pixelAt(goal.dist, this.h) - pixelAt(dist, this.h));
    this.form.view.drag(this, goal, (this.middle.x - x) * slide, (this.middle.y - y) * slide);
    goal.dist = dist;
    this.form.view.bound(this, goal);
    this.wake();
  }

  listen() {
    const { surface, fingers } = this;
    const at = (e) => ({ x: e.clientX, y: e.clientY });
    const down = (e) => {
      if (this.show || e.button) return;
      if (!fingers.size) this.moved = 0;
      fingers.set(e.pointerId, at(e));
    };
    const move = (e) => {
      const from = fingers.get(e.pointerId);
      if (!from) return;
      const to = at(e);
      const spread = () => {
        const [a, b] = [...fingers.values()];
        return Math.hypot(a.x - b.x, a.y - b.y);
      };
      const before = fingers.size === 2 ? spread() : 0;
      fingers.set(e.pointerId, to);
      this.moved += Math.hypot(to.x - from.x, to.y - from.y);
      if (this.moved < SLOP) return;
      if (!surface.hasPointerCapture?.(e.pointerId)) surface.setPointerCapture?.(e.pointerId);
      if (before) {
        const [a, b] = [...fingers.values()];
        this.zoom(spread() / before, (a.x + b.x) / 2, (a.y + b.y) / 2);
      }
      const unit = pixelAt(this.camera.goal.dist, this.h) / fingers.size;
      this.form.view.drag(this, this.camera.goal, (to.x - from.x) * unit, (to.y - from.y) * unit);
      this.form.view.bound(this, this.camera.goal);
      this.wake();
    };
    const up = (e) => {
      fingers.delete(e.pointerId);
      if (!fingers.size) setTimeout(() => (this.moved = 0)); // 等这次的 click 过去：拖完不算点
    };
    const wheel = (e) => {
      e.preventDefault();
      if (!this.show) this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX, e.clientY);
    };
    const all = [["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointercancel", up], ["wheel", wheel, { passive: false }]];
    all.forEach(([name, run, options]) => surface.addEventListener(name, run, options));
    this.stopListening = () => all.forEach(([name, run]) => surface.removeEventListener(name, run));
  }

  // ---------- 位置 ----------

  at(point) {
    return this.camera.project(this.form.place(point, this.layout, 0));
  }

  lampAt(index) {
    const spot = this.layout.spots[index];
    const at = this.camera.project(this.form.place(spot, this.layout, 0.34 * spot.size));
    const r = Math.max(9, at.k * 0.46 * spot.size);
    return { x: at.x, y: at.y, top: at, swing: 0, r, hidden: this.form.hidden?.(spot, this) ?? false };
  }

  look(id) {
    this.hover = id;
    const index = this.items.findIndex((item) => item.id === id);
    if (index >= 0) {
      this.turned = true;
      this.camera.goal = this.form.view.focus(this, this.layout.spots[index]);
      // 说明文字要放在镜头停下来以后的位置
      const { now } = this.camera;
      this.camera.now = { ...this.camera.goal };
      this.camera.lens(this.w, this.h, this.middle);
      const found = this.find(id);
      this.camera.now = now;
      this.camera.lens(this.w, this.h, this.middle);
      this.wake();
      return found;
    }
    this.wake();
    return null;
  }

  point(x, y) {
    const was = this.hover;
    this.hover = null;
    if (!this.show && !this.holding && this.moved < SLOP) {
      let least = Infinity;
      this.items.forEach((item, index) => {
        if (index >= this.layout.spots.length) return;
        const lamp = this.lampAt(index);
        const far = Math.hypot(lamp.x - x, lamp.y - y);
        if (lamp.hidden || far > Math.max(16, lamp.r * 1.05) || far > least) return;
        least = far;
        this.hover = item.id;
      });
    }
    if (was !== this.hover) this.wake(0.4);
    return this.hover === null ? null : this.find(this.hover);
  }

  // ---------- 每一帧 ----------

  // 有动静：接着画一会儿
  wake(seconds = LINGER) {
    this.until = Math.max(this.until ?? 0, (this.time ?? 0) + seconds);
  }

  busy() {
    return Boolean(this.show || this.holding || this.words.length || this.sparks.length || this.rings.length || this.rising.size
      || this.moving || this.gather > 0.01 || Math.abs((this.away ?? 0) - Number(Boolean(this.resting))) > 0.01 || this.level > 0.01 || this.dawning || this.waiting());
  }

  waiting() {
    for (const image of this.images.values()) if (!image) return true;
    return false;
  }

  loop(now) {
    if (this.dead) return;
    this.frame = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.busy() && (this.still ? this.time > 0.2 && this.time >= this.until - LINGER + 0.2 : this.time > this.until)) return;
    this.step(dt);
  }

  step(dt) {
    if (!this.camera) return;
    this.frames = (this.frames ?? 0) + 1;
    // 停下来之前海浪先慢下来
    const calm = this.busy() ? 1 : Math.min(1, Math.max(0, (this.until - this.time) / 1.5));
    if (!this.still) this.air += dt * calm;
    const goal = this.wanted();
    const k = this.still ? 1 : 1 - Math.exp(-dt * 3.2);
    this.dawning = false;
    for (const key in goal) {
      const left = goal[key] - this.sky[key];
      if (left) this.dawning = true;
      this.sky[key] = Math.abs(left) < 0.003 ? goal[key] : this.sky[key] + left * k;
    }
    if (this.dawning || !this.told) this.onSky?.(this.sky);
    this.told = true;
    this.calm = calm;
    this.moving = this.camera.step(dt, this.still);
    this.camera.lens(this.w, this.h, this.middle);
    const start = this.show ? this.form.start(this) : null;
    if (start) this.root = this.at(start);
    super.step(dt);
  }

  // 现在该是什么天色。一开口，天就暗下来；光落了地，再亮回去
  wanted() {
    const { hour, weather, show, holding } = this;
    const dark = holding || (show && show.grow < 0.02 && !show.open);
    const { night, warm, turn } = skyAt(hour);
    return { night: dark ? 1 : night, warm: dark ? 0 : warm, turn, rain: Number(weather === "rain"), snow: Number(weather === "snow") };
  }

  setSky({ hour = this.hour, weather = this.weather }) {
    Object.assign(this, { hour, weather });
    this.wake();
  }

  saved(item, id) {
    super.saved(item, id);
    this.wake();
  }
}
