// 一路放大：几种形式按远近排成一条路，拉到头再往前，就走进下一种。
//   form.nearer、form.farther：镜头离全景多近、多远（倍数）时就该换了；不写就等拉到头
const ROAD = ["stars", "planet", "island", "city"];

// 从 id 往里（in）或往外（out）走一步是哪种形式；没有路了返回 undefined。画不了的形式直接跳过。
export function step(forms, id, way) {
  const road = ROAD.map((name) => forms.find((form) => form.id === name)).filter(Boolean);
  const at = road.findIndex((form) => form.id === id);
  return at < 0 ? undefined : road[at + (way === "in" ? 1 : -1)];
}

// 换到另一种形式算往里还是往外；不在同一条路上时不分里外
export function wayTo(from, to) {
  const [a, b] = [ROAD.indexOf(from), ROAD.indexOf(to)];
  return a < 0 || b < 0 || a === b ? undefined : b > a ? "in" : "out";
}

const PUSH = 0.22; // 到头以后还要再拉这么多，免得碰一下就换
const REST = 160; // 触控板的惯性：停过这么多毫秒，才算新的一下
const SETTLE = 900; // 刚换过来，先让画面落稳

// 到头了还在拉，够了就返回往里还是往外。换过来的那一下惯性不算数。
// now 用事件自己的时间：换形式要盖房子，事件会排队，等处理到时已经晚了
export class Edge {
  constructor(now = performance.now()) {
    Object.assign(this, { born: now, last: now, fresh: false, way: null, pushed: 0 });
  }

  push(by, atEnd, now = performance.now()) {
    if (now - this.last > REST) this.fresh = true;
    this.last = now;
    const way = by > 1 ? "in" : "out";
    if (way !== this.way || !atEnd) this.pushed = 0;
    this.way = way;
    if (!this.fresh || !atEnd || now - this.born < SETTLE) return null;
    this.pushed += Math.abs(Math.log(by));
    if (this.pushed < PUSH) return null;
    this.fresh = false;
    this.pushed = 0;
    return way;
  }
}

// 没有镜头的形式（星图）：滚轮和双指捏合都算「到头了」。返回停止监听的函数
export function pinch(surface, onEdge) {
  const edge = new Edge();
  const fingers = new Map();
  const feel = (by, now) => {
    const way = Number.isFinite(by) && by > 0 && by !== 1 && edge.push(by, true, now);
    if (way) onEdge(way);
  };
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const wheel = (e) => {
    e.preventDefault();
    feel(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.timeStamp);
  };
  const down = (e) => {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    edge.fresh = true;
  };
  const move = (e) => {
    if (!fingers.has(e.pointerId)) return;
    const before = fingers.size === 2 && spread();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (before) feel(spread() / before, e.timeStamp);
  };
  const up = (e) => fingers.delete(e.pointerId);
  const all = [["wheel", wheel, { passive: false }], ["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointercancel", up]];
  all.forEach(([name, run, options]) => surface.addEventListener(name, run, options));
  return () => all.forEach(([name, run]) => surface.removeEventListener(name, run));
}
