import { skyAt } from "../../lib/sky.js";
import { Stage } from "../../stage/stage.js";
import { Edge } from "../journey.js";
import { Camera, pixelAt } from "./camera.js";
import { rise } from "./rise.js";
import { boardAt } from "./signs.js";

// 地图类形式用的引擎：在 Stage 上加了镜头（拖、缩放、飞过去）、地基变成楼、日夜，以及没有动静时停下来不画。
// 形式要多给两样：view = { home, drag, focus, bound }（镜头怎么摆），和 layout(count, items, seed)。
const LINGER = 7; // 最后一次动静之后，海浪再动几秒
const SLOP = 6; // 手指挪了这么多像素才算拖
const TINY = 20; // 楼在画面上的半径小于这么多像素，就点不准
const MOVING = 2.6e6; // 动的时候最多画这么多像素
const VISIT = 3.4; // 楼长出来以后，镜头在它面前停几秒

// 房子代替了灯：灯那一层不要了，灯亮的那一幕换成楼弹出来
const housed = (look) => ({
  ...look,
  layers: look.layers.filter((layer) => layer.id !== "lamps"),
  timeline: look.timeline.map((cue) => ((cue.act ?? cue).id === "bloom" ? rise : cue)),
});

// 镜头是不是离开了全景：拉近了，或者挪开了
const goalOff = (goal, whole, radius) => goal.dist < whole.dist * 0.88 || Math.hypot(goal.x - whole.x, goal.y - whole.y) > radius * 0.25;

export class TownStage extends Stage {
  // signs：要不要在地上写字（signs.js）。hour：几点钟，0 到 24。weather：clear、rain、snow。onSky({ night, warm, rain, snow }) 每次天色变了告诉页面，背景跟着变。onNear(是不是)：镜头离开全景、回到全景时告诉页面。onEdge(way, x, y)：放大（in）或缩小（out）到头了还在拉。surface：接手势的元素，默认是画布
  constructor(canvas, { seed = 1, hour = 21, weather = "clear", surface = canvas, signs = false, onSky, onNear, onEdge, look, ...options }) {
    super(canvas, { ...options, look: housed(look) });
    Object.assign(this, { seed, hour, weather, onSky, onNear, onEdge, edge: new Edge(), surface, signs, neighbours: [], rising: new Map(), air: 0, until: 0, fingers: new Map(), moved: 0, near: false });
    this.sky = this.wanted();
    this.settle();
    this.listen();
    this.wake();
  }

  resize() {
    super.resize();
    this.arrange();
  }

  // 页面上的字和按钮占了哪里（元素的位置），画面让开它们；都不给就用整个画布
  avoid(words, foot) {
    const taken = words && { bottom: words.bottom, foot: foot.top };
    if (JSON.stringify(taken) === JSON.stringify(this.taken)) return;
    this.taken = taken;
    this.arrange();
  }

  arrange() {
    const { w, h, wide, taken } = this;
    const top = !taken ? 0 : wide ? h * 0.1 : Math.min(h * 0.55, taken.bottom);
    const bottom = Math.max(top + h * 0.25, taken?.foot ?? h * 0.94);
    this.room = { rx: w / 2, ry: (bottom - top) / 2 };
    this.aim = { x: w / 2, y: (top + bottom) / 2 }; // 主体该在哪；middle 软软地跟过去
    if (!this.camera || this.time < 0.5 || this.still) this.middle = { ...this.aim };
    this.focus = { x: w / 2, y: h * 0.4 };
    if (!this.camera) return;
    if (this.leave < Infinity) this.wake(); // 正在看刚长出来的楼，看完再回去
    else if (this.near) { // 自己拉近了在看：页面的字变了也不抢镜头
      this.camera.lens(this.w, this.h, this.middle);
      this.wake();
    } else this.frameAll(this.time < 0.5);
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
    // 遗憾做到了：楼从原来的地基上长起来，镜头过去看一眼
    let risen = null;
    this.items.forEach((item, step) => {
      if (before.get(item.id)?.done !== false || item.done === false) return;
      risen = item;
      if (this.still) return;
      this.rising.set(step, this.time + 0.5);
      if (!this.show) {
        this.camera.goal = this.form.view.focus(this, this.layout.spots[step]);
        this.leave = this.time + VISIT;
      }
    });
    this.wake();
    return fresh ?? risen;
  }

  // 认识的人，按远近排好。形式没有 harbour 就不画
  setNeighbours(list) {
    if (JSON.stringify(list) === JSON.stringify(this.neighbours)) return;
    this.neighbours = list;
    this.framed = null;
    this.settle();
    this.wake();
  }

  // 走进一片地
  visit(area) {
    this.leave = Infinity;
    this.camera.goal = this.form.view.area(this, area);
    this.wake();
  }

  settle() {
    const { form, items, show, seed } = this;
    this.before = form.layout(items.length, items, seed);
    this.layout = show ? form.layout(items.length + 1, [...items, show.item], seed) : this.before;
    if (form.harbour && (this.layout.shape !== this.docked || this.met !== this.neighbours)) {
      this.harbour = form.harbour(this.layout, this.neighbours);
      [this.docked, this.met] = [this.layout.shape, this.neighbours];
    }
    const count = this.layout.spots.length;
    if (count !== this.framed) this.frameAll(!this.camera); // 件数没变就不动镜头，免得打断正在看的人
    this.framed = count;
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

  // 从别的形式走过来：同一张平面图就接着原来的镜头
  arrive(pose) {
    if (pose) this.camera.goal = { ...pose };
    this.camera.jump();
    this.wake();
  }

  frameAll(now) {
    this.leave = Infinity;
    const goal = this.form.view.home(this);
    this.camera ??= new Camera(goal);
    this.camera.goal = goal;
    if (now || this.still) this.camera.jump();
    this.camera.lens(this.w, this.h, this.middle);
    this.wake();
  }

  // 放大 by 倍，围着屏幕上的 (x, y)
  zoom(by, x = this.middle.x, y = this.middle.y, now) {
    const { goal } = this.camera;
    const { view, nearer = 0, farther = Infinity } = this.form;
    const far = view.home(this).dist;
    const [least, most] = [view.closest(this), view.farthest?.(this) ?? far * 1.15];
    const dist = Math.min(most, Math.max(least, goal.dist / by));
    const at = goal.dist; // 看拉之前在哪：一下子拉到头的先停住，再拉才换
    const atEnd = by > 1 ? at <= least || at < far * nearer : at >= most || at > far * farther;
    const way = this.edge.push(by, atEnd, now);
    const slide = (pixelAt(goal.dist, this.h) - pixelAt(dist, this.h));
    this.form.view.drag(this, goal, (this.middle.x - x) * slide, (this.middle.y - y) * slide);
    goal.dist = dist;
    view.bound(this, goal);
    this.wake();
    if (way) this.onEdge?.(way, x, y);
  }

  listen() {
    const { surface, fingers } = this;
    const at = (e) => ({ x: e.clientX, y: e.clientY });
    const down = (e) => {
      if (this.show || e.button) return;
      if (!fingers.size) this.moved = 0;
      fingers.set(e.pointerId, at(e));
      this.edge.fresh = true; // 手指重新放下，不是上一下的惯性
      this.speed = null;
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
      this.leave = Infinity; // 自己动手看了，镜头不再抢
      if (!surface.hasPointerCapture?.(e.pointerId)) surface.setPointerCapture?.(e.pointerId);
      if (before) {
        const [a, b] = [...fingers.values()];
        this.zoom(spread() / before, (a.x + b.x) / 2, (a.y + b.y) / 2, e.timeStamp);
      }
      const unit = pixelAt(this.camera.goal.dist, this.h) / fingers.size;
      const [dx, dy] = [(to.x - from.x) * unit, (to.y - from.y) * unit];
      this.form.view.drag(this, this.camera.goal, dx, dy);
      const gap = Math.max(8, e.timeStamp - (this.speed?.at ?? e.timeStamp - 16)) / 1000;
      const mix = (key, now) => (this.speed?.[key] ?? now) * 0.6 + now * 0.4;
      this.speed = before ? null : { x: mix("x", dx / gap), y: mix("y", dy / gap), at: e.timeStamp };
      this.form.view.bound(this, this.camera.goal);
      this.wake();
    };
    const up = (e) => {
      const { coast } = this.form.view;
      if (coast && fingers.has(e.pointerId) && this.speed && e.timeStamp - this.speed.at < 80 && !this.still) {
        this.form.view.drag(this, this.camera.goal, this.speed.x * coast, this.speed.y * coast);
        this.wake();
      }
      this.speed = null;
      fingers.delete(e.pointerId);
      if (!fingers.size) setTimeout(() => (this.moved = 0)); // 等这次的 click 过去：拖完不算点
    };
    const wheel = (e) => {
      e.preventDefault();
      if (!this.show) this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX, e.clientY, e.timeStamp);
    };
    const all = [["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointercancel", up], ["wheel", wheel, { passive: false }]];
    all.forEach(([name, run, options]) => surface.addEventListener(name, run, options));
    this.stopListening = () => all.forEach(([name, run]) => surface.removeEventListener(name, run));
  }

  // ---------- 位置 ----------

  at(point) {
    return this.camera.project(this.form.stand(point, this.layout, 0));
  }

  lampAt(index) {
    const spot = this.layout.spots[index];
    const at = this.camera.project(this.form.stand(spot, this.layout, 0.34 * spot.size));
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
      this.camera.lens(this.w, this.h, this.aim);
      const found = this.find(id);
      this.camera.now = now;
      this.camera.lens(this.w, this.h, this.middle);
      this.wake();
      return found;
    }
    if (id === null && !this.show && this.leave === Infinity) this.frameAll(); // 键盘离开了，回到全景
    this.wake();
    return null;
  }

  // 指着的是哪件事 { item }、哪片地 { area } 还是哪座邻岛 { neighbour }
  point(x, y) {
    const board = this.show || this.holding || this.moved >= SLOP ? null : boardAt(this.boards, x, y);
    const spotted = this.pointed;
    this.pointed = board?.area?.land;
    if (spotted !== this.pointed) this.wake(0.4);
    if (board && !board.item) {
      this.hover = null;
      return board;
    }
    if (board) {
      if (this.hover !== board.item.id) this.wake(0.4);
      this.hover = board.item.id;
      return this.find(this.hover);
    }
    const was = this.hover;
    this.hover = null;
    if (!this.show && !this.holding && this.moved < SLOP) {
      let least = Infinity;
      this.items.forEach((item, index) => {
        if (index >= this.layout.spots.length) return;
        const lamp = this.lampAt(index);
        const far = Math.hypot(lamp.x - x, lamp.y - y);
        if (lamp.hidden || far > Math.max(16, lamp.r * 1.3) || far > least) return;
        least = far;
        this.hover = item.id;
      });
    }
    if (was !== this.hover) this.wake(0.4);
    // 楼小得点不准时，先走进它那片地
    const at = this.hover === null ? -1 : this.items.findIndex((item) => item.id === this.hover);
    if (at >= 0 && this.signs && !this.near && this.boards?.some((b) => b.area) && this.lampAt(at).r < TINY) {
      const area = this.layout.areas.find((one) => one.items.includes(at));
      this.hover = null;
      this.pointed = area.land;
      return { area };
    }
    return this.hover === null ? null : this.find(this.hover);
  }

  // ---------- 每一帧 ----------

  // 有动静：接着画一会儿
  wake(seconds = LINGER) {
    this.until = Math.max(this.until ?? 0, (this.time ?? 0) + seconds);
  }

  busy() {
    return Boolean(this.show || this.holding || this.words.length || this.sparks.length || this.rings.length || this.rising.size
      || this.moving || this.gather > 0.01 || Math.abs((this.away ?? 0) - Number(Boolean(this.resting))) > 0.01 || this.level > 0.01 || this.dawning || this.leave < Infinity || this.waiting());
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
    if (!this.busy() && (this.still ? this.time > 0.2 && this.time >= this.until - LINGER + 0.2 : this.time > this.until)) {
      if (this.detail === 1) return;
      this.detail = 1; // 停下来了，最后画一张最清楚的
      this.step(0);
      return;
    }
    this.pace(now);
    this.step(dt);
  }

  // 动的时候画粗一点，显卡才跟得上；还是跟不上，就再粗一点
  pace(now) {
    const { width, height } = this.canvas;
    const most = this.still ? 1 : Math.min(1, Math.sqrt(MOVING / (width * height)));
    const took = now - (this.drawn ?? now);
    this.drawn = now;
    this.slow = took > 0 && took < 200 ? (this.slow ?? 16) * 0.9 + Math.min(took, 50) * 0.1 : (this.slow ?? 16);
    this.ease ??= 1;
    if (this.slow > 24 && this.ease > 0.6) [this.ease, this.slow] = [Math.max(0.6, this.ease * 0.85), 16];
    this.detail = most * this.ease;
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
    if (this.time > this.leave && !this.show) this.frameAll();
    const { middle, aim } = this;
    const off = Math.hypot(aim.x - middle.x, aim.y - middle.y) > 0.3;
    const pull = off && !this.still ? 1 - Math.exp(-dt * 7) : 1;
    middle.x += (aim.x - middle.x) * pull;
    middle.y += (aim.y - middle.y) * pull;
    this.moving = this.camera.step(dt, this.still) || off;
    this.camera.lens(this.w, this.h, this.middle);
    const whole = this.form.view.home(this);
    const near = (this.form.view.off ?? goalOff)(this.camera.goal, whole, this.layout.radius);
    if (near !== this.near) {
      this.near = near;
      this.onNear?.(near);
    }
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
