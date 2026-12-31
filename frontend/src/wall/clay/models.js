import { C, dark, lit, TINTS } from "./colors.js";

// 黏土小物的画法。都画在同一个格子里：脚底在 BASE，一格 U 像素。
export const [TILT, RISE, U] = [0.62, 0.8, 110];
export const BOX = [3, 2.6];
export const BASE = [1.5, 2];
const TAU = Math.PI * 2;
const at = (x, y, z = 0) => [BASE[0] * U + x * U, BASE[1] * U + y * U * TILT - z * U * RISE];

function poly(c, points, fill) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}

function shadow(c, x, y, r, a = 0.2) {
  const [px, py] = at(x + r * 0.4, y + r * 0.12);
  c.fillStyle = dark(a);
  c.beginPath();
  c.ellipse(px, py, r * U * 1.15, r * U * TILT * 0.95, 0, 0, 7);
  c.fill();
}

function ball(c, x, y, z, r, color) {
  const [px, py] = at(x, y, z);
  const R = r * U;
  const f = c.createRadialGradient(px - R * 0.4, py - R * 0.45, R * 0.1, px, py, R * 1.05);
  f.addColorStop(0, lit(color, 0.38));
  f.addColorStop(0.5, color);
  f.addColorStop(1, lit(color, -0.32));
  c.fillStyle = f;
  c.beginPath();
  c.arc(px, py, R, 0, 7);
  c.fill();
}

// 车出来的形状：rows 是一圈圈 [半径, 高度]
function lathe(c, x, y, rows, color) {
  for (let i = 1; i < rows.length; i++) {
    const [[r0, z0], [r1, z1]] = [rows[i - 1], rows[i]];
    const [[bx, by], [tx, ty]] = [at(x, y, z0), at(x, y, z1)];
    const wide = Math.max(r0, r1, 0.001) * U;
    const f = c.createLinearGradient(bx - wide, 0, bx + wide, 0);
    for (const [stop, k] of [[0, 0.1], [0.3, 0.3], [0.62, 0], [1, -0.34]]) f.addColorStop(stop, lit(color, k));
    c.fillStyle = f;
    c.beginPath();
    c.ellipse(bx, by, r0 * U, r0 * U * TILT, 0, 0, Math.PI);
    c.lineTo(tx - r1 * U, ty);
    c.ellipse(tx, ty, r1 * U, r1 * U * TILT, 0, Math.PI, TAU);
    c.closePath();
    c.fill();
  }
  const [r, z] = rows.at(-1);
  if (r <= 0.02) return;
  const [px, py] = at(x, y, z);
  c.fillStyle = lit(color, 0.34);
  c.beginPath();
  c.ellipse(px, py, r * U, r * U * TILT, 0, 0, 7);
  c.fill();
}

function house(c, wall, roof) {
  const [w, d, h, top, yaw] = [0.32, 0.26, 0.44, 0.32, 0.5];
  const [k, s] = [Math.cos(yaw), Math.sin(yaw)];
  const corners = (a, b) => [[-a, -b], [a, -b], [a, b], [-a, b]].map(([p, q]) => [p * k - q * s, p * s + q * k]);
  const faces = (pts) =>
    pts
      .map((p, i) => {
        const q = pts[(i + 1) % 4];
        const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const n = [(q[1] - p[1]) / long, (p[0] - q[0]) / long];
        return { p, q, n, tone: 0.14 + (n[0] * -0.62 + n[1] * 0.45) * 0.34 };
      })
      .filter(({ n }) => n[1] > 0.01);
  shadow(c, 0, 0, 0.42);
  for (const { p, q, tone } of faces(corners(w, d))) {
    poly(c, [at(...p), at(...q), at(...q, h), at(...p, h)], lit(wall, tone - 0.1));
    const on = (u, z) => at(p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, z);
    poly(c, [on(0.2, h * 0.42), on(0.42, h * 0.42), on(0.42, h * 0.78), on(0.2, h * 0.78)], "#a5ddf5");
    poly(c, [on(0.6, 0), on(0.82, 0), on(0.82, h * 0.62), on(0.6, h * 0.62)], lit(roof, -0.1));
  }
  c.lineJoin = "round";
  c.lineWidth = 0.05 * U;
  for (const { p, q, tone } of faces(corners(w * 1.22, d * 1.26))) {
    c.strokeStyle = lit(roof, tone);
    poly(c, [at(...p, h), at(...q, h), at(0, 0, h + top)], lit(roof, tone));
    c.stroke();
  }
}

export const MODELS = {
  red: (c) => house(c, C.white, "#ff6f61"),
  rose: (c) => house(c, "#ffc2d4", "#4a86f0"),
  tower(c) {
    shadow(c, 0, 0, 0.34);
    lathe(c, 0, 0, [[0.27, 0], [0.23, 0.85]], C.white);
    lathe(c, 0, 0, [[0.29, 0.85], [0.29, 0.95]], C.white);
    lathe(c, 0, 0, [[0.31, 0.95], [0.02, 1.45]], "#4a86f0");
    for (const z of [0.3, 0.62]) {
      const [px, py] = at(-0.03, 0.22, z);
      c.fillStyle = "#4a86f0";
      c.beginPath();
      c.roundRect(px - 0.05 * U, py - 0.09 * U, 0.1 * U, 0.15 * U, 0.05 * U);
      c.fill();
    }
    ball(c, 0, 0, 1.47, 0.055, C.gold);
  },
  peak(c) {
    shadow(c, 0, 0, 0.62, 0.16);
    lathe(c, 0.36, 0.12, [[0.36, 0], [0.03, 0.66]], "#8f8fb0");
    lathe(c, -0.1, 0, [[0.54, 0], [0.2, 0.84]], C.stone);
    lathe(c, -0.1, 0, [[0.21, 0.82], [0.02, 1.16]], "#ffffff");
  },
  tent(c) {
    const k = 1.3;
    shadow(c, 0, 0, 0.42);
    poly(c, [at(-0.34 * k, 0.2 * k), at(0.16 * k, 0.26 * k), at(0, 0, 0.5 * k)], lit(C.orange, 0.12));
    poly(c, [at(0.16 * k, 0.26 * k), at(0.36 * k, -0.06 * k), at(0, 0, 0.5 * k)], lit(C.orange, -0.22));
    poly(c, [at(-0.15 * k, 0.222 * k), at(0.02 * k, 0.243 * k), at(0, 0, 0.34 * k)], "#8a3d2e");
  },
  cake(c) {
    shadow(c, 0, 0, 0.42);
    lathe(c, 0, 0, [[0.42, 0], [0.42, 0.28]], "#ffd9a0");
    lathe(c, 0, 0, [[0.43, 0.22], [0.43, 0.34]], C.pink);
    lathe(c, 0, 0, [[0.26, 0.34], [0.26, 0.58]], C.white);
    for (const [x, color] of [[-0.12, C.blue], [0.02, C.green], [0.15, C.orange]]) {
      lathe(c, x, 0.02, [[0.025, 0.58], [0.025, 0.8]], color);
      ball(c, x, 0.02, 0.86, 0.05, C.gold);
    }
  },
  balloon(c) {
    shadow(c, 0, 0, 0.28);
    c.strokeStyle = C.trunk;
    c.lineWidth = 0.025 * U;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(...at(s * 0.12, 0, 0.3));
      c.lineTo(...at(s * 0.3, 0, 0.85));
      c.stroke();
    }
    lathe(c, 0, 0, [[0.12, 0.08], [0.14, 0.3]], "#b9794a");
    ball(c, 0, 0, 1.12, 0.44, C.pink);
    const [px, py] = at(0, 0, 1.12);
    c.fillStyle = C.gold;
    c.beginPath();
    c.ellipse(px, py, 0.17 * U, 0.44 * U, 0, 0, 7);
    c.fill();
  },
  tree(c) {
    shadow(c, 0, 0, 0.3);
    lathe(c, 0, 0, [[0.05, 0], [0.04, 0.3]], C.trunk);
    ball(c, 0, 0, 0.5, 0.28, C.leaf);
    ball(c, 0.16, 0.05, 0.38, 0.17, "#7ed36f");
  },
  bloom(c) {
    shadow(c, 0, 0, 0.36);
    lathe(c, 0, 0, [[0.06, 0], [0.045, 0.34]], C.trunk);
    ball(c, -0.14, 0, 0.52, 0.24, "#ff86ab");
    ball(c, 0.1, 0, 0.62, 0.3, "#ff9dbb");
    ball(c, 0.2, 0.05, 0.43, 0.18, "#ffc2d4");
  },
  autumn(c) {
    shadow(c, 0, 0, 0.38);
    lathe(c, 0, 0, [[0.06, 0], [0.045, 0.34]], C.trunk);
    ball(c, 0, 0, 0.62, 0.33, C.orange);
    ball(c, 0.22, 0.04, 0.46, 0.2, "#ffc23b");
  },
  pine(c) {
    shadow(c, 0, 0, 0.26);
    lathe(c, 0, 0, [[0.05, 0], [0.05, 0.16]], C.trunk);
    for (const [r, z] of [[0.28, 0.14], [0.22, 0.36], [0.15, 0.57]]) lathe(c, 0, 0, [[r, z], [0.02, z + 0.36]], C.pine);
  },
  frost(c) {
    MODELS.pine(c);
    for (const [r, z] of [[0.17, 0.32], [0.13, 0.54], [0.1, 0.74]]) lathe(c, 0, 0, [[r, z], [0.02, z + 0.2]], "#ffffff");
  },
  palm(c) {
    shadow(c, 0, 0, 0.32);
    for (let i = 0; i < 6; i++) lathe(c, 0.02 * i, 0, [[0.055, i * 0.13], [0.045, (i + 1) * 0.13]], C.trunk);
    const [x, y] = at(0.12, 0, 0.8);
    c.lineCap = "round";
    [[-0.5, 0.12], [0.5, 0.12], [-0.42, -0.2], [0.42, -0.2], [0, -0.34], [-0.2, 0.24], [0.22, 0.24]].forEach(([dx, dy], i) => {
      c.strokeStyle = i % 2 ? C.leaf : "#5fd08a";
      c.lineWidth = 0.11 * U;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + dx * 0.6 * U, y + (dy - 0.24) * U, x + dx * U, y + dy * U);
      c.stroke();
    });
    ball(c, 0.1, 0.05, 0.76, 0.06, "#b9794a");
  },
  pot(c) {
    shadow(c, 0, 0, 0.5);
    lathe(c, 0, 0, [[0.36, 0], [0.5, 0.2], [0.5, 0.42]], "#ff6f61");
    lathe(c, 0, 0, [[0.53, 0.42], [0.53, 0.47]], C.white);
    lathe(c, 0, 0, [[0.44, 0.475], [0.44, 0.48]], C.gold);
    for (const [x, y, color] of [[-0.18, -0.08, C.green], [0.14, 0.12, C.orange], [0.12, -0.16, C.white], [-0.1, 0.18, C.pink]]) ball(c, x, y, 0.5, 0.09, color);
  },
};
export const TREES = ["tree", "bloom", "pine", "autumn"];

// 小苗：什么都还没做成的人，也有一座自己颜色的小房子
const ROOFS = { sprout: true };
const SHAPES = { hike: "peak", home: "red", family: "rose", city: "tower", camp: "tent", birthday: "cake", skydive: "balloon" };

// 其余的类别立一块圆牌，牌上就是那枚图标
function sign(c, image) {
  shadow(c, 0, 0, 0.3);
  lathe(c, 0, 0, [[0.24, 0], [0.18, 0.1]], C.white);
  lathe(c, 0, 0, [[0.05, 0.1], [0.05, 0.5]], C.white);
  const [px, py] = at(0, 0, 0.92);
  const R = 0.46 * U;
  c.fillStyle = lit(C.stone, -0.1);
  c.beginPath();
  c.arc(px + 0.05 * U, py + 0.03 * U, R, 0, 7);
  c.fill();
  c.fillStyle = C.white;
  c.beginPath();
  c.arc(px, py, R, 0, 7);
  c.fill();
  const r = R * 0.86;
  if (image) c.drawImage(image, px - r, py - r, r * 2, r * 2);
}

// 一件事长什么样：→ [存图用的名字, 画法]；图标还没解码好时先不存
export function modelOf(icon, tint, image) {
  if (ROOFS[icon]) return [`house${tint}`, (c) => house(c, C.white, TINTS[tint % TINTS.length])];
  if (SHAPES[icon]) return [SHAPES[icon], MODELS[SHAPES[icon]]];
  return [image ? `sign ${icon}` : null, (c) => sign(c, image)];
}

export function figure(c, shirt, hair) {
  shadow(c, 0, 0, 0.17, 0.26);
  lathe(c, 0, 0, [[0.17, 0], [0.19, 0.16], [0.11, 0.48]], shirt);
  ball(c, 0, 0, 0.62, 0.18, "#ffdcb8");
  const [hx, hy] = at(0, 0, 0.66);
  c.fillStyle = hair;
  c.beginPath();
  c.arc(hx, hy, 0.19 * U, Math.PI * 0.98, Math.PI * 2.02);
  c.quadraticCurveTo(hx, hy - 0.08 * U, hx - 0.19 * U, hy);
  c.fill();
}
