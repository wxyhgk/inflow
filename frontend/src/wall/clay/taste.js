import { chance } from "../world.js";
import { alpha, C, clamp, MEADOW } from "./colors.js";
import { TREES } from "./models.js";

// 每个人带来的是哪一类事，他那块地方就长成什么样：地面、树、飘的东西、小人怎么动。
// 加一类：在 TASTES 里写一行；没写的按进来的次序给一块草地。
const TAU = Math.PI * 2;
const SNOW = { ground: ["#ffffff", "#cfeaff"], trees: ["frost", "pine"], bit: "flake", move: "glide" };
const HILLS = { ground: ["#6fcf8a", "#d3ec8c"], trees: ["pine", "pine", "autumn"], bit: "leaf", move: "stride" };
const SHORE = { ground: [C.sand, "#8fe6ee"], trees: ["palm"], bit: "bubble", move: "float" };
const ROAD = { ground: ["#ffe08a", "#c8f0a8"], trees: ["tree", "autumn"], bit: "spark", move: "dash" };
const SKY = { ground: ["#bfe0ff", "#ffffff"], trees: ["tree", "pine"], bit: "cloud", move: "leap" };
const TOWN = { ground: ["#f6c9a0", "#ffe9b8"], trees: ["autumn", "tree"], bit: "cloud", move: "stride" };
const NIGHT = { ground: ["#a99bf0", "#6f7fe0"], trees: ["pine"], bit: "star", move: "float" };
const WARM = { ground: ["#ffb0c8", "#ffd6e2"], trees: ["bloom"], bit: "heart", move: "sway" };
const PAPER = { ground: ["#fff1c9", "#ffd98a"], trees: ["autumn"], bit: "page", move: "sway" };
const TASTES = {
  hike: HILLS, camp: HILLS, ski: SNOW, sea: SHORE, swim: SHORE,
  run: ROAD, cycle: ROAD, health: ROAD, skydive: SKY, trip: SKY, train: TOWN, city: TOWN,
  stars: NIGHT, photo: { ...NIGHT, ground: ["#ffd0a8", "#c9b8ff"], bit: "spark", move: "sway" },
  family: WARM, love: WARM, friend: WARM, home: { ...WARM, ground: ["#ffc9a8", "#ffe9b8"], trees: ["tree", "bloom"] },
  pet: { ...WARM, ground: ["#ffd98a", "#ffc9a8"], trees: ["tree"], bit: "paw", move: "leap" },
  read: PAPER, write: PAPER, study: PAPER, work: PAPER,
  music: { ground: ["#ff9fc4", "#ffd34d"], trees: ["bloom", "autumn"], bit: "note", move: "dance" },
  paint: { ground: ["#7fd0ff", "#ff9fb6"], trees: ["bloom", "tree", "autumn"], bit: "drop", move: "sway" },
  cook: { ground: ["#ffc07a", "#ffe08a"], trees: ["autumn"], bit: "steam", move: "sway" },
  plant: { ground: ["#8fe08a", "#ffc2d4"], trees: ["bloom", "bloom", "tree"], bit: "petal", move: "sway" },
  birthday: { ground: ["#ffc2d4", "#bfe0ff"], trees: ["bloom", "tree"], bit: "confetti", move: "dance" },
};
export const tasteOf = (thing, tint) =>
  TASTES[thing] ?? { ground: [MEADOW[tint % MEADOW.length], MEADOW[(tint + 3) % MEADOW.length]], trees: TREES, bit: "leaf", move: "stride" };

const oval = (g, x, y, rx, ry, turn = 0) => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, 7);
  g.fill();
};
const line = (g, wide, ...points) => {
  g.lineWidth = wide;
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
};
const BRIGHT = [C.pink, C.blue, C.gold, C.green, C.orange];

// 飘着的小东西，都画在 (0, 0) 周围两三毫米里；n 是第几个
const BITS = {
  flake(g) {
    g.strokeStyle = "#ffffff";
    for (const a of [0, TAU / 6, TAU / 3]) line(g, 0.7, [-Math.cos(a) * 2.2, -Math.sin(a) * 2.2], [Math.cos(a) * 2.2, Math.sin(a) * 2.2]);
  },
  leaf(g, n) {
    g.fillStyle = [C.leaf, C.orange, "#ffc23b"][n % 3];
    oval(g, 0, 0, 2.4, 1.2, 0.5);
  },
  bubble(g) {
    g.fillStyle = alpha("#ffffff", 0.4);
    oval(g, 0, 0, 2.2, 2.2);
    g.strokeStyle = "#ffffff";
    g.lineWidth = 0.5;
    g.stroke();
    g.fillStyle = "#ffffff";
    oval(g, -0.8, -0.8, 0.6, 0.6);
  },
  spark(g, n) {
    g.fillStyle = n % 2 ? C.gold : "#ffffff";
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 0.8 : 2.4;
      g.lineTo(Math.cos((i / 8) * TAU) * r, Math.sin((i / 8) * TAU) * r);
    }
    g.fill();
  },
  cloud(g) {
    g.fillStyle = "#ffffff";
    oval(g, -1.7, 0.3, 1.6, 1.2);
    oval(g, 0.2, -0.5, 1.9, 1.7);
    oval(g, 2, 0.4, 1.4, 1.1);
  },
  star(g, n) {
    g.fillStyle = n % 3 ? C.hot : "#ffffff";
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const [r, a] = [i % 2 ? 1.1 : 2.4, (i / 10) * TAU - Math.PI / 2];
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.fill();
  },
  heart(g, n) {
    g.fillStyle = n % 2 ? C.pink : "#ff5f8a";
    g.beginPath();
    g.moveTo(0, 2.2);
    g.bezierCurveTo(-3.6, -0.6, -1.8, -3, 0, -1);
    g.bezierCurveTo(1.8, -3, 3.6, -0.6, 0, 2.2);
    g.fill();
  },
  page(g) {
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.roundRect(-1.8, -2.3, 3.6, 4.6, 0.5);
    g.fill();
    g.strokeStyle = "#9fb6d8";
    for (const y of [-1, 0.1, 1.2]) line(g, 0.4, [-1, y], [1, y]);
  },
  paw(g) {
    g.fillStyle = "#a8683f";
    oval(g, 0, 0.8, 1.5, 1.2);
    for (const [x, y] of [[-1.7, -0.5], [-0.6, -1.4], [0.6, -1.4], [1.7, -0.5]]) oval(g, x, y, 0.6, 0.75);
  },
  note(g, n) {
    g.fillStyle = g.strokeStyle = [C.ink, "#d6336c", "#5b4bd6"][n % 3];
    oval(g, -0.9, 1.6, 1.2, 0.9, -0.3);
    line(g, 0.6, [0.1, 1.4], [0.1, -2.2], [1.7, -1.3]);
  },
  drop(g, n) {
    g.fillStyle = BRIGHT[n % BRIGHT.length];
    oval(g, 0, 0, 2, 1.8);
    oval(g, 2.1, 1.3, 0.7, 0.7);
  },
  steam(g) {
    g.strokeStyle = "#ffffff";
    for (const x of [-1.2, 1.2]) line(g, 0.9, [x, 2], [x + 0.7, 0.8], [x - 0.4, -0.6], [x + 0.3, -2]);
  },
  petal(g, n) {
    g.fillStyle = n % 2 ? "#ff86ab" : "#ffffff";
    for (let i = 0; i < 5; i++) oval(g, Math.cos((i / 5) * TAU) * 1.3, Math.sin((i / 5) * TAU) * 1.3, 1, 1);
    g.fillStyle = C.gold;
    oval(g, 0, 0, 0.8, 0.8);
  },
  confetti(g, n) {
    g.fillStyle = BRIGHT[n % BRIGHT.length];
    g.beginPath();
    g.roundRect(-1.5, -0.8, 3, 1.6, 0.4);
    g.fill();
  },
};
export const kinds = Object.keys(BITS);
const FALLS = new Set(["flake", "leaf", "petal", "page", "confetti"]); // 往下落；其余往上飘

export function bit(g, kind, n, x, y, k, a, turn) {
  if (a <= 0.02 || k <= 0.02) return;
  g.save();
  g.globalAlpha = clamp(a);
  g.translate(x, y);
  g.rotate(turn);
  g.scale(k, k);
  BITS[kind](g, n);
  g.restore();
}

// 在 (cx, cy) 周围 wide × high 毫米里飘着。t 是大家共用的时刻，所以每块屏上都在同一个地方
export function drift(g, kind, t, seed, { cx, cy, wide, high, count, size, a }) {
  if (a <= 0.02) return;
  for (let n = 0; n < count; n++) {
    const slow = 4.2 + chance(seed, n * 3) * 3;
    const q = (t / 1000 / slow + chance(seed, n * 3 + 1)) % 1;
    const swing = Math.sin(q * 7 + n * 2);
    const x = cx + (((n + 0.2 + chance(seed, n * 3 + 2) * 0.6) / count) - 0.5) * wide + swing * 3 * size;
    const y = cy + (FALLS.has(kind) ? q - 0.5 : 0.5 - q) * high;
    bit(g, kind, n, x, y, size * (0.8 + chance(seed, n + 90) * 0.5), a * Math.sin(q * Math.PI) ** 0.6, swing * 0.4);
  }
}

export const SHOWER = 1.5;
// 一起溅开：在场每个人的那一样都有。since 是过了多少秒
export function shower(g, tastes, x, y, since, far, count = 22) {
  if (since <= 0 || since >= SHOWER || !tastes.length) return;
  const p = since / SHOWER;
  const out = 1 - (1 - p) ** 3;
  for (let n = 0; n < count; n++) {
    const a = ((n + chance(11, n) * 0.7) / count) * TAU;
    const reach = far * (0.5 + chance(23, n) * 0.7) * out;
    bit(g, tastes[n % tastes.length].bit, n, x + Math.cos(a) * reach, y + Math.sin(a) * reach * 0.8 + p * p * 12 - Math.sin(p * Math.PI) * 8, (far / 40) * (1 + chance(5, n) * 0.5), (1 - p) * 2.2, a + p * 3);
  }
}

// 小人自己的动法：往旁边、往上挪多少毫米，歪多少。on 从 0 到 1，停下时回到原地
export function gait(move, t, tint, on) {
  if (on <= 0) return [0, 0, 0];
  const s = t / 1000 + tint * 0.37;
  const [x, up, lean] = {
    stride: [0, Math.abs(Math.sin(s * 5)) * 1.6, Math.sin(s * 5) * 0.07],
    dash: [Math.sin(s * 4) * 2.4, Math.abs(Math.sin(s * 11)) * 2.4, 0.16 * Math.sign(Math.cos(s * 4)) * Math.min(1, Math.abs(Math.cos(s * 4)) * 3)],
    leap: [0, Math.max(0, Math.sin(s * 4)) * 7, Math.sin(s * 2) * 0.1],
    glide: [Math.sin(s * 1.8) * 5, 0, Math.cos(s * 1.8) * 0.26],
    float: [Math.sin(s * 1.4) * 1.5, 2.4 + Math.sin(s * 2.4) * 2.2, Math.sin(s * 1.7) * 0.12],
    dance: [Math.sin(s * 6) * 2, Math.abs(Math.sin(s * 6)) * 3.4, Math.sin(s * 6) * 0.24],
    sway: [0, 0, Math.sin(s * 2.6) * 0.15],
  }[move];
  return [x * on, up * on, lean * on];
}
