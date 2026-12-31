import { mix, span } from "./draw.js";

// 画面的引擎：循环、尺寸、状态、命中和时间线。怎么画都在 layers/ 和 acts/，怎么排在 forms/，用哪些由主题决定。
//
// layers 每帧按顺序 draw(stage, g, dt)。
// timeline 每一项是一幕，或 {act, seconds, overlap} 改它的时长、与前一幕重叠的秒数：
//   { id, seconds, overlap?, start?(stage, show), draw(stage, g, p, dt, show), end?(stage, show) }
//   p 是这一幕的进度 0..1。end 只在演完时调用；中途收尾不会补演。
//
// 层和幕可以读：w h wide size root orb focus picture lamp（尺寸和位置）、time still、colors font glow images、
//   form layout before items hover fading、words length holding level gather away；可以往 sparks rings 里添东西，用 pulse() 让背景亮一下。
// 幕之间只通过 show 接力：item words；seen 画面亮度、veil 背景变暗、grow 新的线长出多少、open 灯开了多少。
export class Stage {
  constructor(canvas, { look, form, loadImage, pulse, onDone, still }) {
    Object.assign(this, { canvas, form, loadImage, pulse, onDone, still });
    this.g = canvas.getContext("2d");
    this.colors = look.colors;
    this.font = look.font;
    this.layers = [...form.layers, ...look.layers];
    this.timeline = schedule(look.timeline);
    this.glow = glowSprite(look.colors.glow);
    this.items = [];
    this.seen = null; // 见过的事；第一次读到清单之前是 null
    this.images = new Map();
    this.fading = new Map(); // 图标刚换过的灯：id → {key: 原来的图标}
    this.sparks = [];
    this.rings = [];
    this.layout = this.before = form.layout(0);
    this.level = 0; // 说话的强弱
    this.gather = 0; // 按住时光聚拢的程度
    this.resting = false; // 记完了，让人走：说话的那团光也退下
    this.away = 0; // 退下了多少 0..1
    this.words = [];
    this.length = 0;
    this.holding = false;
    this.show = null; // 正在上演的一件事
    this.hover = null; // 指着的那件事的 id
    this.time = 0;
    this.last = 0;
    this.lamp = 0.07;
    this.resize();
    this.loop = this.loop.bind(this);
    this.frame = requestAnimationFrame(this.loop);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.dead = true;
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const dpr = Math.min(devicePixelRatio, 2);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w;
    this.h = h;
    this.wide = w / h > 1.2;
    // 和天光里太阳的位置对齐：主体站在日出前面
    this.size = this.wide ? h * 0.7 : Math.min(w * 0.92, h * 0.5);
    this.root = { x: w * (this.wide ? 0.7 : 0.5), y: this.wide ? h * 0.86 : h * 0.74 };
    this.orb = { x: w / 2, y: h - (this.wide ? 104 : 112) };
    this.focus = { x: this.root.x, y: this.root.y - this.size * 0.6 };
    this.picture = Math.min(h * 0.46, w * 0.68);
  }

  // ---------- 清单 ----------

  load(key) {
    if (this.images.has(key)) return;
    this.images.set(key, null);
    this.loadImage(key).then((image) => this.images.set(key, image));
  }

  // 已经在画面上的保持原位，新的接在后面。
  // 不是在这里说的、从别处记下的新事，会自己长出来；返回那一件，没有就返回 null。
  setItems(items) {
    items.forEach((item) => this.load(item.key));
    if (this.show) this.show.saved = items.find((item) => item.id === this.show.item.id);
    const rank = new Map(this.items.map((item, index) => [item.id, index]));
    const place = (item) => rank.get(item.id) ?? rank.size;
    const next = items.filter((item) => item.id !== this.show?.item.id).sort((a, b) => place(a) - place(b));
    const fresh = this.seen ? next.filter((item) => !this.seen.has(item.id)) : [];
    this.seen ??= new Set();
    items.forEach((item) => this.seen.add(item.id));

    const busy = this.show || this.holding || this.words.length;
    const grown = busy || !fresh.length ? null : fresh.reduce((a, b) => (b.id > a.id ? b : a));
    this.items.forEach((old) => this.swap(old, items.find((item) => item.id === old.id)));
    this.items = next.filter((item) => item !== grown);
    if (grown) this.play(grown, "seed");
    else this.settle();
    return grown;
  }

  // 后台把一件事认得更准时，图标会变：只换灯里的画，不重演。
  swap(old, item) {
    if (item && item.key !== old.key && !this.still) this.fading.set(item.id, { key: old.key });
  }

  settle() {
    this.before = this.form.layout(this.items.length);
    this.layout = this.show ? this.form.layout(this.items.length + 1) : this.before;
  }

  // 自己说的那件事存好了，换上正式的 id。
  saved(item, id) {
    item.id = id;
    this.seen?.add(id);
  }

  // ---------- 说话 ----------

  // length 是这句话的总字数，用来一开始就把行分匀
  hold(length) {
    this.finish();
    this.length = length;
    this.holding = true;
    this.words = [];
  }

  hear(text) {
    for (const char of [...text].slice(this.words.length)) this.words.push({ char, born: this.time });
    this.level = 1;
    this.pulse(0.1);
  }

  cancel() {
    this.holding = false;
    this.words = [];
  }

  // 松手：这句话长成一盏灯。
  release(item) {
    this.holding = false;
    this.load(item.key);
    this.pulse(0.8);
    this.play(item);
  }

  // ---------- 时间线 ----------

  // from 是从哪一幕开始；时间线里没有这一幕就从头演。
  play(item, from) {
    const first = Math.max(0, this.timeline.findIndex(({ act }) => act.id === from));
    const at = this.time - (this.timeline[first]?.from ?? 0);
    this.show = { item, words: this.words, at, next: first, playing: [], veil: 0, grow: 0, open: 0 };
    this.words = [];
    this.settle();
    if (this.still) this.finish();
  }

  // 停在结果上；再次按下时也会走到这里，不必等动画放完。
  finish() {
    if (!this.show) return;
    const { failed, item: said, saved: item = said } = this.show; // 存好以后以清单里的版本为准
    this.show = null;
    if (!failed && !this.items.some((i) => i.id === item.id)) {
      this.items = [...this.items, item];
      this.swap(said, item); // 演的时候一直用开始时的图标，灯亮了再换
    }
    this.settle();
    this.onDone(item);
  }

  fail() {
    if (this.show) this.show.failed = true;
    this.finish();
  }

  // 到点的幕开始，演完的幕结束。
  advance() {
    const { show, timeline } = this;
    const t = this.time - show.at;
    // 先收尾再开场，不重叠的两幕才接得上
    show.playing = show.playing.filter((cue) => {
      if (t < cue.to) return true;
      cue.act.end?.(this, show);
      return false;
    });
    while (show.next < timeline.length && t >= timeline[show.next].from) {
      const cue = timeline[show.next++];
      cue.act.start?.(this, show);
      show.playing.push(cue);
    }
    if (show.next === timeline.length && !show.playing.length) this.finish();
  }

  drawActs(g, dt) {
    const { show } = this;
    if (!show) return;
    const t = this.time - show.at;
    for (const { act, from, to } of show.playing) act.draw(this, g, span(t, from, to), dt, show);
  }

  // ---------- 位置 ----------

  // 把形式里的坐标换成屏幕坐标
  at(point) {
    const bend = this.still ? 0 : (this.form.sway?.(point, this.time) ?? 0);
    return { x: this.root.x + (point.x + bend) * this.size, y: this.root.y - point.y * this.size };
  }

  lampAt(index) {
    const top = this.at(this.layout.spots[index]);
    const r = this.lamp * this.size;
    if (!this.form.hang) return { ...top, top, swing: 0, r };
    const swing = this.still ? 0 : Math.sin(this.time * 1.1 + index * 1.7) * 0.07;
    const cord = this.size * this.form.hang + r;
    return { x: top.x + Math.sin(swing) * cord, y: top.y + Math.cos(swing) * cord, top, swing, r };
  }

  // 某件事的灯此刻在哪：{item, x, y, r}
  find(id) {
    const index = this.items.findIndex((item) => item.id === id);
    return index < 0 ? null : { item: this.items[index], ...this.lampAt(index) };
  }

  // 键盘选到哪盏灯；null 表示都没有
  look(id) {
    this.hover = id;
    return this.find(id);
  }

  // 指到哪盏灯
  point(x, y) {
    this.hover = null;
    if (this.show || this.holding) return null;
    const reach = Math.max(22, this.lamp * this.size * 1.15);
    this.items.forEach((item, index) => {
      const lamp = this.lampAt(index);
      if (Math.hypot(lamp.x - x, lamp.y - y) < reach) this.hover = item.id;
    });
    return this.hover === null ? null : this.find(this.hover);
  }

  // ---------- 每一帧 ----------

  loop(now) {
    if (this.dead) return;
    this.frame = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.step(dt);
  }

  step(dt) {
    this.time += dt;
    if (this.show) this.advance();
    const count = this.items.length + (this.show ? 1 : 0);
    this.lamp += (mix(0.078, 0.046, span(count, 6, 36)) - this.lamp) * (this.still ? 1 : 1 - Math.exp(-dt * 3));
    this.away += ((this.resting ? 1 : 0) - this.away) * (this.still ? 1 : 1 - Math.exp(-dt * 4));
    this.g.clearRect(0, 0, this.w, this.h);
    for (const layer of this.layers) layer.draw(this, this.g, dt);
    this.level *= Math.exp(-dt * 5);
    this.gather += ((this.holding ? 1 : 0) - this.gather) * (1 - Math.exp(-dt * 6));
  }
}

function schedule(timeline) {
  let end = 0;
  return timeline.map((entry) => {
    const { act, seconds = act.seconds, overlap = act.overlap ?? 0 } = entry.act ? entry : { act: entry };
    const from = Math.max(0, end - overlap);
    end = Math.max(end, from + seconds);
    return { act, from, to: from + seconds };
  });
}

function glowSprite(stops) {
  const c = new OffscreenCanvas(128, 128);
  const g = c.getContext("2d");
  const light = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([at, color]) => light.addColorStop(at, color));
  g.fillStyle = light;
  g.fillRect(0, 0, 128, 128);
  return c;
}
