// 换形式时的过渡，像幻灯片的「平滑」。新旧两幅画面跟着同一个镜头推进（或拉远）：起步慢、中间快，
// 到了冲过一点再弹回来，最快的那一刻交接。每件事是一颗小球，一颗接一颗弹到新的位置。
// 曲线由主题给（move 管镜头，hop 管小球）。哪两种形式之间都能用，只要 stage 有 find(id)。
const ZOOM = { in: 2.3, out: 1 / 2.3 }; // 往里走时旧画面放大到多少倍
const NEAR = { in: 1.3, out: 1 / 1.3 }; // 同一张平面图：地方没变，只轻轻推一下
const PLAIN = 0.8; // 不在同一条路上：退一步再换
const LATE = 0.26; // 最后一颗比第一颗晚多少秒
const MOST = 160; // 最多飞这么多颗

const clamp = (k) => Math.max(0, Math.min(1, k));
const smooth = (k) => k * k * (3 - 2 * k);

// 旧画面拍一张，记下每件事在哪
export function capture(stage) {
  const { canvas, w, h } = stage;
  const image = document.createElement("canvas");
  Object.assign(image, { width: canvas.width, height: canvas.height });
  if (canvas.width && canvas.height) image.getContext("2d").drawImage(canvas, 0, 0);
  const spots = new Map(stage.items.slice(0, stage.layout.spots.length).map(({ id }) => [id, stage.find(id)]));
  return { image, w, h, spots, id: stage.form.id, layout: stage.form.layout, pose: stage.camera && { ...stage.camera.goal } };
}

// veil 是盖在上面、不接手势的画布；stage 是已经摆好的新画面。colors 是小球的颜色。返回中途停下的函数。
export function morph(veil, from, stage, { way, colors, move, hop, onEnd }) {
  const { canvas } = stage;
  const { w, h, image } = from;
  const g = veil.getContext("2d");
  const scale = Math.min(devicePixelRatio, 2);
  Object.assign(veil, { width: Math.round(w * scale), height: Math.round(h * scale) });
  const { x: cx, y: cy } = stage.middle ?? { x: w / 2, y: h / 2 };
  const far = (from.layout === stage.form.layout ? NEAR : ZOOM)[way] ?? PLAIN;
  const both = stage.items.filter(({ id }) => from.spots.has(id)).slice(0, MOST);
  // 从中间往外，一圈一圈地起跳
  const order = both
    .map((item) => ({ item, a: from.spots.get(item.id) }))
    .sort((p, q) => Math.hypot(p.a?.x - cx, p.a?.y - cy) - Math.hypot(q.a?.x - cx, q.a?.y - cy));
  const length = Math.max(move.last, hop.last + LATE);
  let [frame, begun] = [0, null];

  const paint = (t) => {
    const k = move(t);
    // 两幅画面差一个固定的倍数，一起变，看上去是一个镜头
    const [old, now] = [far ** k, far ** (k - 1)];
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, w, h);
    const swap = smooth(clamp((k - 0.2) / 0.55));
    g.globalAlpha = 1 - swap;
    if (swap < 1) g.drawImage(image, cx - cx * old, cy - cy * old, w * old, h * old);
    canvas.style.opacity = smooth(clamp((k - 0.08) / 0.5));
    canvas.style.transformOrigin = `${cx}px ${cy}px`;
    canvas.style.transform = `scale(${now})`;
    const put = (p, by) => ({ x: cx + (p.x - cx) * by, y: cy + (p.y - cy) * by });
    order.forEach(({ item, a }, i) => {
      const own = t - (LATE * i) / order.length;
      const b = stage.find(item.id);
      if (!a || !b || own <= 0) return;
      const go = hop(own);
      // 落稳以前淡掉，露出新画面里的它
      const shown = clamp(own / 0.12) * (1 - smooth(clamp((own - hop.last * 0.45) / (hop.last * 0.4)))) * (1 - (a.hidden ? 1 - clamp(go) : 0) - (b.hidden ? clamp(go) : 0));
      if (shown <= 0) return;
      const [p, q] = [put(a, old), put(b, now)];
      const [dx, dy] = [q.x - p.x, q.y - p.y];
      const lift = Math.sin(Math.PI * clamp(go)) * Math.min(110, 24 + Math.hypot(dx, dy) * 0.25);
      // 飞得快时顺着方向拉长，落地时压扁一点
      const speed = clamp((hop(own + 0.016) - go) / 0.09);
      const r = (5 + Math.min(9, (a.r + b.r) * 0.16)) * shown;
      g.globalAlpha = Math.min(1, shown * 1.4);
      g.fillStyle = colors[i % colors.length];
      g.beginPath();
      g.ellipse(p.x + dx * go, p.y + dy * go - lift, r * (1 + speed * 0.7), r * (1 - speed * 0.25), Math.atan2(dy, dx), 0, Math.PI * 2);
      g.fill();
    });
    g.globalAlpha = 1;
  };

  const stop = () => {
    cancelAnimationFrame(frame);
    Object.assign(canvas.style, { opacity: "", transform: "", transformOrigin: "" });
    veil.width = 0;
    onEnd?.();
  };
  const loop = (now) => {
    begun ??= now; // 新画面第一帧要盖房子，会慢一点；从它画完开始算
    const t = (now - begun) / 1000;
    if (t >= length) return stop();
    paint(t);
    frame = requestAnimationFrame(loop);
  };
  paint(0);
  frame = requestAnimationFrame(() => (frame = requestAnimationFrame(loop)));
  return stop;
}
