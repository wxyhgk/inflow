// 攒三角形的本子。只有数，没有浏览器的东西：网页拿去给 WebGL，iOS 拿去给 SceneKit 都行。
//   verts  每个顶点 6 个数：位置、法线
//   colors 每个顶点一个 0xAABBGGRR；AA 是夜里自己发光的程度
//   index  三个一组
//   lights [x, y, z, 大小, 0xRRGGBB]…  夜里的一团光
// dye 是给颜色换个色相的函数，见 vary.js
// 下笔前用 frame 定好「站在哪、朝哪、多大」，之后的坐标都是本地的：x 向右、y 向后、z 向上。
const TAU = Math.PI * 2;

export class Mesh {
  constructor() {
    this.verts = [];
    this.colors = [];
    this.index = [];
    this.lights = [];
    this.frame({ o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] });
  }

  // tall：只把高度拉长几倍
  frame({ o, x, y, z, scale = 1, tall = 1 }) {
    Object.assign(this, { o, ax: x, ay: y, az: z, up: z.map((k) => k * tall), scale });
  }

  // 画完了：换成紧凑的数组，之后只读
  done() {
    this.verts = Float32Array.from(this.verts);
    this.colors = Uint32Array.from(this.colors);
    this.index = Uint32Array.from(this.index);
    return this;
  }

  world(x, y, z) {
    const { o, ax, ay, up, scale: s } = this;
    return [0, 1, 2].map((k) => o[k] + (ax[k] * x + ay[k] * y + up[k] * z) * s);
  }

  point(x, y, z, nx, ny, nz, color, shade = 1) {
    const { o, ax, ay, az, up, scale: s, verts, dye } = this;
    const long = Math.hypot(nx, ny, nz) || 1;
    for (let k = 0; k < 3; k++) verts.push(o[k] + (ax[k] * x + ay[k] * y + up[k] * z) * s);
    for (let k = 0; k < 3; k++) verts.push((ax[k] * nx + ay[k] * ny + az[k] * nz) / long);
    return this.colors.push(tone(dye ? (color.length ? [dye(color[0]), color[1]] : dye(color)) : color, shade)) - 1;
  }

  light(x, y, z, size, color = 0xffc46b) {
    this.lights.push([...this.world(x, y, z), size * this.scale, color]);
  }

  face(points, color, normal, shade) {
    const [a, b, c] = points;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = normal ?? [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const first = points.map((p) => this.point(...p, ...n, color, shade))[0];
    for (let i = 2; i < points.length; i++) this.index.push(first, first + i - 1, first + i);
  }

  // 一圈一圈往上套的壳。shape 见 rounded()；levels：[高度, 往里收多少, 法线朝上的程度, 明暗]
  shell(shape, levels, color) {
    const n = shape.length;
    const rings = levels.map(([z, inset = 0, up = 0, shade = 1]) => {
      const first = this.colors.length;
      for (const [x, y, nx, ny] of shape) this.point(x - nx * inset, y - ny * inset, z, nx * (1 - up), ny * (1 - up), up, color, shade);
      return first;
    });
    for (let r = 1; r < rings.length; r++)
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        this.index.push(rings[r - 1] + i, rings[r - 1] + j, rings[r] + j, rings[r - 1] + i, rings[r] + j, rings[r] + i);
      }
  }

  lid(shape, z, inset, color, shade) {
    const middle = this.point(...centroid(shape), z, 0, 0, 1, color, shade);
    const first = this.colors.length;
    for (const [x, y, nx, ny] of shape) this.point(x - nx * inset, y - ny * inset, z, 0, 0, 1, color, shade);
    for (let i = 0; i < shape.length; i++) this.index.push(middle, first + i, first + ((i + 1) % shape.length));
  }

  // 倒了圆角的柱体。脚下暗一点，像真的压在地上
  block(shape, z0, z1, color, { bevel = 0.035, top = color, foot = true } = {}) {
    const b = Math.min(bevel, (z1 - z0) / 2);
    const low = foot ? [[z0, 0, 0, 0.7], [Math.min(z0 + 0.16, z1 - b), 0, 0, 1]] : [[z0]];
    this.shell(shape, [...low, [z1 - b], [z1 - b * 0.3, b * 0.3, 0.55], [z1, b, 1]], color);
    this.lid(shape, z1, b, top);
  }

  // 尖顶：从檐口收到一点
  peak(shape, z0, height, color, { apex = centroid(shape), eave = 0.045 } = {}) {
    this.shell(shape, [[z0, 0.04, -0.6, 0.7], [z0, 0, 0, 0.85], [z0 + eave, 0, 0.3]], color);
    const n = shape.length;
    for (let i = 0; i < n; i++) {
      const [a, b] = [shape[i], shape[(i + 1) % n]];
      const slope = (p) => Math.hypot(p[0] - apex[0], p[1] - apex[1]) / height;
      const first = this.point(a[0], a[1], z0 + eave, a[2], a[3], slope(a), color);
      this.point(b[0], b[1], z0 + eave, b[2], b[3], slope(b), color);
      this.point(apex[0], apex[1], z0 + eave + height, a[2] + b[2], a[3] + b[3], slope(a) * 2, color);
      this.index.push(first, first + 1, first + 2);
    }
  }

  // 一块有厚度的板，四个角逆时针
  slab(corners, thick, color) {
    const [a, b, , d] = corners;
    const u = [0, 1, 2].map((k) => b[k] - a[k]);
    const v = [0, 1, 2].map((k) => d[k] - a[k]);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const long = Math.hypot(...n) * (n[2] < 0 ? -1 : 1);
    n = n.map((k) => k / long);
    const under = corners.map((p) => p.map((k, i) => k - n[i] * thick));
    this.face(corners, color, n);
    this.face(under, color, n.map((k) => -k), 0.6);
    corners.forEach((p, i) => {
      const j = (i + 1) % 4;
      this.face([p, corners[j], under[j], under[i]], color, [...[0, 1, 2].map((k) => (p[k] + corners[j][k]) / 2 - (corners[0][k] + corners[2][k]) / 2)], 0.86);
    });
  }

  // 双坡顶。corners 是墙脚的四个角；along 为 1 时屋脊沿着 a→b
  gable(corners, z0, height, roof, wall, { along = 0, over = 0.07, thick = 0.05 } = {}) {
    const [a, b, c, d] = along ? corners : [...corners.slice(1), corners[0]];
    const half = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, z0 + height];
    const [p, q] = [half(a, d), half(b, c)];
    this.face([[...a, z0], [...d, z0], p], wall, outward(a, d, b));
    this.face([[...b, z0], [...c, z0], q], wall, outward(b, c, a));
    const push = (from, to, by) => from.map((k, i) => k + ((to[i] - k) / (Math.hypot(...to.map((m, j) => m - from[j])) || 1)) * by);
    const [p1, q1] = [push(p, q, -over), push(q, p, -over)];
    for (const [s, e] of [[a, b], [d, c]]) {
      const low = [push([...s, z0], [...e, z0], -over), push([...e, z0], [...s, z0], -over)];
      const eave = [push(low[0], p1, -over), push(low[1], q1, -over)];
      this.slab([eave[0], eave[1], q1, p1].map(([x, y, z]) => [x, y, z + thick]), thick, roof);
    }
  }

  // 车出来的形状：profile 是 [半径, 高度]…；soft 时上下也圆滑
  lathe(cx, cy, profile, color, { sides = 18, soft = false, from = 0, turn = TAU } = {}) {
    const slopes = profile.slice(1).map(([r, z], i) => [z - profile[i][1], profile[i][0] - r]);
    const ring = ([r, z], [out, up], shade) => {
      const first = this.colors.length;
      for (let i = 0; i <= sides; i++) {
        const a = from + (i / sides) * turn;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        this.point(cx + c * r, cy + s * r, z, c * out, s * out, up, color, shade);
      }
      return first;
    };
    const join = (a, b) => {
      for (let i = 0; i < sides; i++) this.index.push(a + i, a + i + 1, b + i + 1, a + i, b + i + 1, b + i);
    };
    if (soft) {
      const unit = slopes.map(([a, b]) => [a, b].map((k) => k / (Math.hypot(a, b) || 1)));
      const rings = profile.map((p, i) => ring(p, [0, 1].map((k) => (unit[i - 1]?.[k] ?? unit[i][k]) + (unit[i]?.[k] ?? unit[i - 1][k]))));
      rings.slice(1).forEach((b, i) => join(rings[i], b));
    } else slopes.forEach((slope, i) => join(ring(profile[i], slope), ring(profile[i + 1], slope)));
  }

  post(x, y, r, z0, z1, color, sides = 10) {
    this.lathe(x, y, [[r, z0], [r, z1 - r * 0.3], [r * 0.7, z1], [0, z1]], color, { sides });
  }

  ball(x, y, z, r, color, { flat = 1, rows = 7, sides = 12, cut = 0 } = {}) {
    const profile = Array.from({ length: rows + 1 }, (_, i) => {
      const a = -Math.PI / 2 + cut + (i / rows) * (Math.PI - cut);
      return [Math.cos(a) * r, z + Math.sin(a) * r * flat];
    });
    this.lathe(x, y, profile, color, { sides, soft: true });
  }

  box(x, y, z, w, d, h, color, options) {
    this.block(rect(x, y, w, d, Math.min(w, d) * 0.18), z, z + h, color, { foot: false, bevel: Math.min(w, d, h) * 0.18, ...options });
  }
}

const outward = (a, b, inner) => {
  const n = [b[1] - a[1], a[0] - b[0], 0];
  return n[0] * (a[0] - inner[0]) + n[1] * (a[1] - inner[1]) > 0 ? n : [-n[0], -n[1], 0];
};

export const centroid = (shape) => [0, 1].map((k) => shape.reduce((sum, p) => sum + p[k], 0) / shape.length);

// 把凸多边形（逆时针）的角磨圆。返回 [x, y, 法线x, 法线y]…
export function rounded(corners, radius, steps = 4) {
  const n = corners.length;
  return corners.flatMap((p, i) => {
    const [a, b] = [corners[(i + n - 1) % n], corners[(i + 1) % n]];
    const unit = (q) => {
      const long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      return [(q[0] - p[0]) / long, (q[1] - p[1]) / long, long];
    };
    const [u, v] = [unit(a), unit(b)];
    const half = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) / 2;
    const r = Math.min(radius, Math.min(u[2], v[2]) * 0.48 * Math.tan(half));
    const mid = [u[0] + v[0], u[1] + v[1]];
    const long = Math.hypot(...mid) || 1;
    const c = [0, 1].map((k) => p[k] + (mid[k] / long) * (r / Math.sin(half)));
    const from = Math.atan2(u[0], -u[1]); // 前一条边的外法线
    let sweep = Math.atan2(-v[0], v[1]) - from;
    while (sweep > Math.PI) sweep -= TAU;
    while (sweep < -Math.PI) sweep += TAU;
    return Array.from({ length: steps + 1 }, (_, k) => {
      const t = from + (sweep * k) / steps;
      return [c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r, Math.cos(t), Math.sin(t)];
    });
  });
}

export const rect = (x, y, w, d, r = 0.03, steps = 3) =>
  rounded([[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2]], r, steps);

export const circle = (x, y, r, sides = 20) =>
  Array.from({ length: sides }, (_, i) => {
    const [c, s] = [Math.cos((i / sides) * TAU), Math.sin((i / sides) * TAU)];
    return [x + c * r, y + s * r, c, s];
  });

// 每条边往里（负数往外）挪 by，仍是同样多的角
export function inset(corners, by) {
  const n = corners.length;
  const lines = corners.map((a, i) => {
    const b = corners[(i + 1) % n];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, ny] = [(b[1] - a[1]) / long, (a[0] - b[0]) / long];
    return [nx, ny, nx * a[0] + ny * a[1] - by];
  });
  return lines.map((l, i) => {
    const k = lines[(i + n - 1) % n];
    const det = k[0] * l[1] - k[1] * l[0] || 1e-6;
    return [(k[2] * l[1] - l[2] * k[1]) / det, (k[0] * l[2] - l[0] * k[2]) / det];
  });
}

// 颜色写成 0xRRGGBB，或 [0xRRGGBB, 夜里发光的程度 0..1]
function tone(color, shade) {
  const [rgb, glow] = Array.isArray(color) ? color : [color, 0];
  const part = (at) => Math.min(255, ((rgb >> at) & 255) * shade) | 0;
  return ((Math.round(glow * 255) << 24) | (part(0) << 16) | (part(8) << 8) | part(16)) >>> 0;
}
