import { iconImage } from "../../frontend/src/icons/art.js";
import { studio } from "../../frontend/src/wall/clay/studio.js";
import { agents, DOCKS } from "./agents.js";
import { bridge } from "./bridge.js";
import { chat, LAND } from "./chat.js";
import { mark, orbAt, TALK, talk, wear } from "./ending.js";
import { burst, CANDY, clouds, dot, FONT, glow, halo, INK, sky, TAU, word } from "./parts.js";
import { facing, H, planet, theme, W } from "./planets.js";
import { beat, BEAT, chance, clamp, lerp, LONG, smooth, span, spring, track } from "./time.js";
import { CUT, openWalls, walls } from "./walls.js";

const canvas = document.querySelector("canvas");
const g = canvas.getContext("2d");

// ---------- 虚构的清单 ----------
const KEYS = ["swim", "birthday", "hike", "skydive", "city", "read", "sea", "stars", "home", "camp", "work", "music", "love", "ski", "sea", "train", "paint", "skydive", "pet", "run", "swim", "plant", "cook", "hike", "study", "photo", "stars", "family", "trip", "write", "sea", "city", "friend", "camp", "cycle", "skydive", "music", "birthday", "swim", "work", "ski", "read", "love", "stars"];
const WANT = new Set([1, 5, 13, 21, 29, 37]); // 想做的，先留一块空地
const list = (keys, from, want = new Set()) => keys.map((key, i) => ({ id: from + i, key, title: "", done: !want.has(i) }));
const BORN = KEYS.map((_, i) => (i === 0 ? 12 : i < 3 ? 13.5 + i * 0.5 : i < 10 ? 14.5 + (i - 2) * 0.5 : 18.5 + ((i - 10) / (KEYS.length - 11)) * 3.2)).map(beat);
const FOLK = [["couple", 20], ["family", 16], ["family", 22], ["friend", 14], ["friend", 24], ["friend", 12], ["friend", 18]].map(([tie, count], i) => ({ id: 21 + i, name: "", tie, count, tie_id: i, things: null }));
const POPS = FOLK.map((_, i) => beat(40 + i * 0.35));
const THEIRS = ["swim", "love", "city", "sea", "music", "hike", "skydive", "home", "swim", "pet", "stars", "read", "train", "camp", "sea", "birthday", "paint", "work", "cook", "ski", "stars", "trip", "sea", "photo"];

let mine, theirs, there, art, big, texted, wished;
const images = new Map();
const docked = []; // 每个 Agent 带来的是第几件
window.ready = async () => {
  mine = planet(list(KEYS, 1, WANT), 1, FOLK);
  theirs = planet(list(THEIRS, 200), 7);
  const home = facing(mine.stage.layout.spots[0]);
  there = theirs.stage.layout.face;
  const face = mine.stage.layout.face;
  const near = home.yaw + Math.atan2(Math.sin(face - home.yaw), Math.cos(face - home.yaw)); // 和 home.yaw 同一圈里的正面
  A.yaw = track([[0, home.yaw + 0.5], [9, home.yaw, 0.4], [13.5, near - 0.55, 0.26, 1], [18, near + 0.45, 0.24, 1], [20.5, near, 0.3, 1], [46, near - 0.35, 0.2, 1]]);
  A.pitch = track([[0, home.pitch - 0.2], [9, home.pitch + 0.05, 0.4], [14, 0.0, 0.3, 1], [18, 0.28, 0.25, 1], [20.5, 0.12, 0.3, 1]]);
  // 第二件是想做的：就在第一座楼旁边，先留一块空地
  const [px, py] = [1000, 700];
  mine.look(poseA(beat(14.4)));
  const off = (i) => { const p = mine.spotAt(i); return p.hidden ? 1e9 : Math.hypot(p.x - px, p.y - py); };
  wished = KEYS.map((_, i) => i).slice(1).reduce((a, b) => (off(b) < off(a) ? b : a));
  WANT.add(wished);
  BORN[wished] = beat(14);
  mine.stage.setItems(list(KEYS, 1, WANT));
  // 聊天里那句、每个 Agent，各挑一座离它最近、看得见的楼
  const pose = poseA(beat(33));
  mine.look(pose);
  const free = KEYS.map((_, i) => i).filter((i) => i > 9 && !WANT.has(i) && !mine.spotAt(i).hidden);
  const take = (deg, at) => {
    const [x, y] = [pose.x + Math.cos((deg * Math.PI) / 180) * 260, pose.y + Math.sin((deg * Math.PI) / 180) * 220];
    const far = (i) => Math.hypot(mine.spotAt(i).x - x, mine.spotAt(i).y - y);
    const best = free.reduce((a, b) => (far(b) < far(a) ? b : a));
    free.splice(free.indexOf(best), 1);
    BORN[best] = beat(at);
    return best;
  };
  texted = take(-150, LAND);
  for (const [at, deg] of DOCKS) docked.push(take(deg, at));
  for (const key of new Set([...KEYS, ...THEIRS])) images.set(key, await iconImage(key, theme));
  art = studio(5, new Map());
  big = studio(24, new Map());
  await openWalls();
  // 别人的星球先拍好照
  for (let i = 0; i < 90; i++) mine.draw(beat(42), poseA(beat(42)), { born: BORN, pops: POPS });
  return LONG;
};

// ---------- 镜头 ----------
const kick = (t) => [LAND, ...DOCKS.map(([at]) => at)].reduce((sum, at) => (t > beat(at) ? sum + 0.03 * Math.exp(-(t - beat(at)) * 6) * Math.sin((t - beat(at)) * 24) : sum), 0);
const A = {
  px: track([[0, 1000], [12.6, 860, 0.3, 1], [14.6, 560, 0.34, 1], [18, 420, 0.3, 1], [20.5, 335, 0.4, 0.8], [28, 285, 0.5, 0.9], [36.6, 78, 0.4, 0.95], [44, 292, 0.42, 0.9]], true),
  x: track([[0, 960], [21.6, 1240, 0.5, 0.75], [27.4, 960, 0.5, 0.75], [44, 505, 0.42, 0.85]]),
  y: track([[0, 2350], [8.3, 640, 0.42, 0.85], [14, 560, 0.4, 1], [18, 510, 0.4, 1], [28, 505, 0.4, 1], [36.6, 540, 0.4, 1], [44, 700, 0.42, 0.9]]),
};
const B = {
  px: track([[0, 1], [42, 52, 1.2, 0.5], [44, 272, 0.4, 0.85]], true),
  x: track([[0, 1475], [44, 1415, 0.42, 0.85]]),
  y: track([[0, 330], [44, 700, 0.42, 0.85]]),
};
const poseA = (t) => ({ yaw: A.yaw(t), pitch: A.pitch(t), px: A.px(t) * (1 + kick(t)), x: A.x(t), y: A.y(t), lift: 0.3 });
const poseB = (t) => ({ yaw: there + 1 - t * 0.03, pitch: 0.14, px: B.px(t), x: B.x(t), y: B.y(t) });

// ---------- 说出一件事 ----------
const SAID = [..."学会游泳了"];
const SPOKEN = SAID.map((_, i) => 2 + i * 0.75);
const ORB = { x: W / 2, y: 660 };
function voice(c, t) {
  const n = t / BEAT;
  if (n > 8.6) return;
  const level = clamp(SPOKEN.reduce((sum, b) => sum + (n > b ? Math.exp(-(t - beat(b)) * 4.5) : 0), 0)) * (0.8 + 0.2 * Math.sin(t * 23));
  const gather = smooth(span(n, 1.2, 2)) * (1 - smooth(span(n, 7.4, 8)));
  // 声音一圈圈传开
  SPOKEN.forEach((b, i) => halo(c, ORB.x, ORB.y, t - beat(b), 620, CANDY[i % 3], 1.5));
  // 四周的小光点被吸过来
  for (let i = 0; i < 70; i++) {
    const k = (t - beat(1.5) - chance(i) * beat(5)) / (0.9 + chance(i + 9) * 0.5);
    if (k <= 0 || k >= 1) continue;
    const a = chance(i + 50) * TAU + k * 0.9;
    const far = (460 + chance(i + 70) * 420) * (1 - k * k) + 90;
    dot(c, ORB.x + Math.cos(a) * far, ORB.y + Math.sin(a) * far * 0.72, 9 * Math.sin(k * Math.PI) * (0.6 + chance(i + 5) * 0.7), CANDY[i % CANDY.length]);
  }
  // 松手前先鼓一下，再缩成一点光
  const go = span(n, 7.35, 8.1);
  const size = 3.1 * spring(t + 0.12, 1.5, 0.42) * (1 + 0.22 * Math.sin(Math.min(1, go * 2) * Math.PI)) * (1 - 0.86 * smooth(go * 1.6 - 0.6));
  if (n < 8.15) orbAt(c, { ...ORB, size, level, gather, t });
  // 说出的字，最后被吸进圆球
  c.font = `700 118px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = INK;
  SAID.forEach((char, i) => {
    const k = spring(t - beat(SPOKEN[i]), 2.1, 0.4);
    const q = smooth(span(n, 6.6 + i * 0.12, 7.35 + i * 0.12)) ** 1.6;
    if (k <= 0.01 || q >= 1) return;
    c.save();
    c.translate(lerp(W / 2 + (i - 2) * 148, ORB.x, q) + Math.sin(q * Math.PI) * (i - 2) * 46, lerp(300 - Math.cos((i - 2) * 0.5) * 34 + Math.sin(t * 3 + i) * 6 + (1 - k) * 150, ORB.y, q));
    c.scale(k * (1 - q * 0.85), k * (1 - q * 0.85));
    c.rotate((i - 2) * 0.05 * (1 - q) + q * (i - 2) * 0.5);
    c.fillText(char, 0, 0);
    c.restore();
  });
}

// ---------- 光落下来 ----------
function lightAt(t) {
  const k = span(t, beat(8), beat(12));
  const e = k < 0.5 ? 0.5 * (1 - (1 - 2 * k) ** 2.2) : 0.5 + 0.5 * (2 * k - 1) ** 2.4;
  const to = mine.spotAt(0, 0.1);
  const q = 1 - e;
  return [q ** 3 * ORB.x + 3 * q * q * e * 620 + 3 * q * e * e * 1330 + e ** 3 * to.x, q ** 3 * ORB.y + 3 * q * q * e * 40 + 3 * q * e * e * -20 + e ** 3 * to.y];
}
function light(c, t) {
  const n = t / BEAT;
  if (n < 7.95 || n > 12.05) return;
  const born = spring(t - beat(7.95), 2, 0.5);
  for (let i = 26; i >= 0; i--) {
    const then = t - i * 0.02;
    if (then < beat(8)) continue;
    const [x, y] = lightAt(then);
    dot(c, x + (chance(i) - 0.5) * i * 1.1, y + (chance(i + 7) - 0.5) * i * 1.1, 15 * (1 - i / 27), i % 3 ? "#ffd84d" : CANDY[i % 6]);
  }
  const [x, y] = lightAt(t);
  const r = 190 * born * (1 + 0.1 * Math.sin(t * 18));
  c.drawImage(glow, x - r, y - r, r * 2, r * 2);
  dot(c, x, y, 21 * born, "#ffffff");
}

// ---------- 星球上的一切 ----------
function planets(c, t) {
  const n = t / BEAT;
  const a = poseA(t);
  const image = n > 7.8 ? mine.draw(t, a, { born: BORN, pops: POPS }) : null;
  const space = image ? mine.stage.space : 0;
  sky(c, space);
  clouds(c, 900 * smooth(span(n, 7.6, 12.5)) - 120 - 260 * smooth(span(n, 44, 47)), t, (1 - space) * lerp(0.75, 0.45, smooth(span(n, 12, 17))));
  if (!image) return;
  c.drawImage(image, 0, 0, W, H);
  if (n > 41.95) {
    const b = poseB(t);
    c.drawImage(theirs.draw(t, b, { alone: true }), 0, 0, W, H);
    burst(c, b.x, b.y, t - beat(42.1), { count: 16, reach: 120, size: 8 });
    bridge(c, t, a, b, { art, images });
  }
  // 每长出一座，那里就蹦出几颗糖
  if (n < 24)
    BORN.forEach((at, i) => {
      if (t < at || t > at + 1.1) return;
      const p = mine.spotAt(i, 0.4);
      if (p.hidden) return;
      const size = i === 0 ? 3.2 : clamp(a.px / 420, 0.7, 1.7);
      if (i === 0) halo(c, p.x, p.y, t - at, 420);
      burst(c, p.x, p.y, t - at, { count: i ? 9 : 34, reach: 78 * size, size: i ? 7 * size : 15, seed: i + 1, long: i ? 0.8 : 1.1 });
    });
  const plot = mine.spotAt(wished, 0.1);
  for (const late of [0, 0.5, 1]) halo(c, plot.x, plot.y, t - beat(14 + late), 170, "#ffc928", 0.9);
  chat(c, t, mine.spotAt(texted, 0.5));
  agents(c, t, a, docked.map((i) => () => mine.spotAt(i, 0.7)));
}

window.seek = (t) => {
  t = clamp(t, 0, LONG - 1e-4);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  if (t < beat(CUT)) {
    planets(g, t);
    voice(g, t);
    light(g, t);
  } else {
    sky(g, 0);
    clouds(g, -260, t, 0.33);
    walls(g, t, planets, TALK);
    talk(g, t, images);
    wear(g, t, big, images.get("swim"));
    mark(g, t);
  }
  word(g, ["遇", "见"], 960, beat(51.1), beat(52.8), t, { size: 120 });
  word(g, ["在", "一", "起"], 975, beat(76), beat(81.6), t);
};
window.shot = async (t) => {
  window.seek(t);
  const blob = await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.95));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
};
