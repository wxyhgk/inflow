import { assemble, lightsOf } from "../town/assemble.js";
import { Camera, distanceFor } from "../town/camera.js";
import { rng } from "../town/random.js";
import { Renderer } from "../town/renderer.js";
import { STYLE } from "../town/style.js";
import { Ground } from "./ground.js";
import { layout } from "./layout.js";
import { Orbit } from "./orbit.js";
import * as things from "./things.js";
import { sun, view } from "./view.js";

// 最外一层：一颗星球就是一个人。自己的在中间（还是原来那颗，只是远了），认识的人绕在旁边，越亲近离得越近。
// 别人的星球各拍一张照片，贴在该在的地方；拍照一帧只拍一颗，不卡。
const PATH = { couple: 0.44, family: 0.68, friend: 0.98 }; // 离中间多远；1 是画面边上
const LEAN = 0.6; // 银河斜着看：上下压扁
const MOST = 12; // 最多画几个人
const SIDE = 440; // 照片多大（像素）
const FRAME = 2; // 照片里，星球半径的几倍是画面半边
const STUFF = 26; // 别人的星球上最多画几件
const TAU = Math.PI * 2;
const DISC = 800; // 旋涡的画布多大
const smooth = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

// 银河能铺多开（像素），和现在比最远时放大了几倍
const spread = ({ room: whole, open: room = whole }) => ({ rx: Math.min(room.rx * 0.8, room.ry * 1.75), ry: Math.min(room.ry * 0.86, room.rx * 1.45) });
const grown = (stage) => view.farthest(stage) / stage.camera.now.dist;

// 每个人的位置：同一种关系的在同一圈上。只跟名单有关，算一次
export function harbour(_, neighbours) {
  const shown = neighbours.slice(0, MOST);
  return shown.map((one, k) => {
    const ring = PATH[one.tie] ?? PATH.friend;
    const spot = { x: 0, y: 0, r: 0 };
    const angle = -0.42 + (k / shown.length) * TAU; // 各占一个方向，里圈外圈就不会叠在一起
    return {
      ...one, color: STYLE.next.dot[one.tie], angle, ring,
      size: 0.075 + 0.04 * Math.min(1, one.count / 24),
      // 此刻在画面的哪里；离得近时银河已经在画面外
      where(stage) {
        const { rx, ry } = spread(stage);
        const by = grown(stage);
        const a = angle + stage.air * 0.008;
        spot.x = stage.middle.x + Math.cos(a) * ring * rx * by;
        spot.y = stage.middle.y + Math.sin(a) * ring * ry * by;
        spot.r = this.size * Math.min(stage.open.rx, stage.open.ry) * 1.25 * by * (1 + 0.14 * Math.sin(a));
        return spot;
      },
      // 名牌写在星球底下
      at(stage) {
        if (!(stage.space > 0.55)) return null;
        const p = this.where(stage);
        return { x: p.x, y: p.y + p.r * 1.3 + 16 };
      },
    };
  });
}

// 指着谁的星球
export const neighbourAt = (stage, x, y) => (stage.harbour ?? []).find((one) => {
  const p = one.where(stage);
  return Math.hypot(p.x - x, p.y - y) < Math.max(22, p.r * 1.15);
}) ?? null;

// ---------- 拍照 ----------

function shoot(renderer, one, night) {
  const stuff = one.things
    ? one.things.slice(0, STUFF).map(({ id, icon, done }) => ({ id, key: icon, done, title: "" }))
    : Array.from({ length: Math.min(STUFF, one.count) }, (_, k) => ({ id: k + 1, key: null, done: true, title: "" }));
  const plan = layout(stuff.length, stuff, one.id);
  const ground = new Ground(one.id, 5);
  ground.update(plan);
  renderer.ground(ground);
  const parts = assemble(things, plan, stuff);
  renderer.fill(renderer.still, parts);
  renderer.lights(lightsOf(parts));
  const camera = new Orbit({ yaw: plan.face, pitch: 0.12, lift: 0, dist: distanceFor(plan.radius * FRAME, SIDE / 2, SIDE) }, plan.radius);
  camera.aim = Camera.prototype.aim.bind(camera); // 看着正中间，不斜
  camera.now = { x: 0, y: 0, z: 0, ...camera.now };
  camera.lens(SIDE, SIDE, { x: SIDE / 2, y: SIDE / 2 });
  const sky = { night, warm: 0, turn: 0, rain: 0, snow: 0 };
  const light = sun({ camera: { now: camera.now, aim: Orbit.prototype.aim.bind(camera) }, sky });
  const shot = renderer.draw(
    { ball: plan.radius, center: [0, 0, 0], reach: plan.radius + 3.4, sea: 9, ...sky, view: camera.view, sun: light, w: SIDE, h: SIDE, dpr: 1, time: 0, detail: 1 },
    [{ batch: renderer.still, first: 0, count: renderer.still.count }], true,
  );
  const image = new OffscreenCanvas(SIDE, SIDE);
  image.getContext("2d").drawImage(shot, 0, 0);
  return image;
}

// 还没拍的、天色变了的，一帧拍一颗。全拍完就把相机收起来
function develop(stage, album) {
  const night = Math.round(stage.sky.night);
  const next = (stage.harbour ?? []).find((one) => album.photos.get(one.id)?.night !== night);
  if (!next) {
    album.renderer?.destroy();
    album.renderer = null;
    return;
  }
  album.renderer ??= Renderer.make();
  if (!album.renderer) return;
  album.photos.set(next.id, { night, image: shoot(album.renderer, next, night) });
  stage.wake(1);
}

// 趁没动静时先备好，拉远时就不卡：一帧只做一样，隔几帧再做下一样
function prepare(stage, album) {
  album.rest = (album.rest ?? 0) - 1;
  if (album.rest > 0) return;
  album.rest = 4;
  if (album.colors !== stage.colors) Object.assign(album, { colors: stage.colors, disc: null }); // 换了主题
  if (!album.disc) {
    const { dust, heart } = stage.colors.galaxy;
    album.disc = swirl(stage.colors.galaxy);
    album.gems = dust.map((color) => gem(color, heart));
  }
  else develop(stage, album);
}

// ---------- 银河 ----------

// 一张旋涡：两条手臂的糖果色星尘，中间一团光。画一次，之后只是转和放大
function swirl({ dust, heart }) {
  const c = new OffscreenCanvas(DISC, DISC);
  const g = c.getContext("2d");
  const mid = DISC / 2;
  const random = rng(20);
  const mist = (x, y, r, color, alpha) => {
    const light = g.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, color);
    light.addColorStop(1, `${color}00`);
    g.globalAlpha = alpha;
    g.fillStyle = light;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const arm = (t, side, off) => {
    const a = t * 5.2 + side * Math.PI + off;
    const r = (0.08 + 0.74 * t) * mid;
    return [mid + Math.cos(a) * r, mid + Math.sin(a) * r];
  };
  for (let i = 0; i < 90; i++) {
    const t = random();
    const [x, y] = arm(t, i % 2, (random() - 0.5) * 0.5);
    mist(x, y, (0.1 + 0.1 * random()) * mid, dust[Math.floor(t * 4.99)], 0.36 * (1 - t * 0.6));
  }
  mist(mid, mid, mid * 0.4, heart, 0.55);
  for (let i = 0; i < 1500; i++) {
    const t = random() ** 0.8;
    const [x, y] = arm(t, i % 2, (random() + random() - 1) * 0.75);
    g.globalAlpha = (0.35 + random() * 0.65) * (1 - t * 0.35);
    g.fillStyle = dust[Math.floor(random() * dust.length)];
    g.beginPath();
    g.arc(x, y, 0.7 + random() ** 4 * 3.4, 0, TAU);
    g.fill();
  }
  return c;
}

// 每件做成的事是一颗亮星，历年的都在；第几件就在哪里，新添一件时别的不动
export function starsOf(items) {
  return items.filter((item) => item.done).map((_, k) => {
    const [a, r] = [k * 2.39996 + 0.7, Math.sqrt(0.06 + 0.94 * ((k * 0.754878 + 0.31) % 1)) * 1.12];
    return { x: Math.cos(a) * r, y: Math.sin(a) * r, size: 7 + ((k * 7) % 5) * 1.6, beat: k * 1.7, tint: k };
  });
}

// 一颗亮星的画：外面一圈光，中间一个白点。每种颜色画一次
const GLOW = 48;
function gem(color, heart) {
  const c = new OffscreenCanvas(GLOW, GLOW);
  const g = c.getContext("2d");
  const mid = GLOW / 2;
  const light = g.createRadialGradient(mid, mid, 0, mid, mid, mid);
  light.addColorStop(0, heart);
  light.addColorStop(0.2, color);
  light.addColorStop(0.45, `${color}66`);
  light.addColorStop(1, `${color}00`);
  g.fillStyle = light;
  g.fillRect(0, 0, GLOW, GLOW);
  return c;
}

const random = rng(61);
const FAR = Array.from({ length: 340 }, () => [random(), random(), 0.6 + random() ** 4 * 2.6, random() * 6, Math.floor(random() * 97)]);

export const galaxy = {
  id: "galaxy",
  draw(stage, g) {
    if (!stage.camera || stage.plain) return;
    const album = (stage.album ??= { photos: new Map(), renderer: null, disc: null });
    const { space = 0, w, h, middle, air } = stage;
    if (stage.town && (space > 0 || (stage.time > 1 && !stage.moving && !stage.show))) prepare(stage, album);
    if (space < 0.005) return;
    const { dust } = stage.colors.galaxy;
    // 星星：近的动得多，远的几乎不动
    const by = grown(stage);
    const push = 1 + (by - 1) * 0.06;
    for (const [x, y, r, k, tint] of FAR) {
      g.globalAlpha = space * (0.6 + 0.4 * Math.sin(air * 0.7 + k));
      g.fillStyle = dust[tint % dust.length];
      g.beginPath();
      g.arc(w / 2 + (x - 0.5) * w * 1.1 * push, h / 2 + (y - 0.5) * h * 1.1 * push, r, 0, TAU);
      g.fill();
    }
    const { rx, ry } = spread(stage);
    g.save();
    g.translate(middle.x, middle.y);
    g.scale((rx / DISC) * 3 * by, (ry / DISC) * 3 * by * (rx > ry ? 1 : 0.9));
    g.rotate(air * 0.012);
    g.globalAlpha = smooth(space * 1.3 - 0.3);
    if (album.disc) g.drawImage(album.disc, -DISC / 2, -DISC / 2);
    g.restore();

    if (album.items !== stage.items) Object.assign(album, { items: stage.items, stars: starsOf(stage.items) });
    const bright = Math.max(1, Math.min(rx, ry) / 170); // 画面大，星星也大
    const turn = air * 0.012;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    for (let i = 0; album.gems && i < album.stars.length; i++) {
      const { x, y, size, beat, tint } = album.stars[i];
      const half = size * bright * (0.85 + 0.15 * Math.sin(air * 1.3 + beat));
      g.globalAlpha = smooth(space * 1.5 - 0.4);
      g.drawImage(album.gems[tint % album.gems.length], middle.x + (x * cos - y * sin) * rx * by - half, middle.y + (x * sin + y * cos) * ry * by - half, half * 2, half * 2);
    }

    // 一圈一圈的轨道，是那种关系的颜色
    const show = smooth(space * 1.8 - 0.35);
    g.lineWidth = 2;
    for (const tie in PATH) {
      if (!stage.harbour?.some((one) => one.tie === tie)) continue;
      g.strokeStyle = `#${STYLE.next.dot[tie].toString(16).padStart(6, "0")}`;
      g.globalAlpha = show * 0.5;
      g.beginPath();
      g.ellipse(middle.x, middle.y, PATH[tie] * rx * by, PATH[tie] * ry * by, 0, 0, TAU);
      g.stroke();
    }
    for (const one of stage.harbour ?? []) {
      const photo = album.photos.get(one.id);
      if (!photo) continue;
      const p = one.where(stage);
      photo.born ??= stage.time;
      const t = stage.still ? 9 : stage.time - photo.born;
      const pop = t > 1.2 ? 1 : 1 - Math.exp(-5 * t) * Math.cos(11 * t);
      const half = p.r * FRAME * pop * (stage.pointed === one ? 1.12 : 1);
      g.globalAlpha = show;
      g.drawImage(photo.image, p.x - half, p.y - half, half * 2, half * 2);
    }
    g.globalAlpha = 1;
  },
};
