// 奇异吸引子。公式和参数取自 Syntopia/StrangeAttractors cf5dec2 的 Attractors.js（MIT，Mikael Hvidtfeldt Christensen，
// 全文见 lab/licenses/strange-attractors.txt）。改动：写成就地积分，不再每步新建数组；另加了每种的视角和大小。
//   step(p, i, h)  把 p[i..i+2] 往前推一小步
export const ATTRACTORS = [
  {
    id: "aizawa", h: 0.012, start: [0.1, 0, 0], center: [0, 0, 0.6], size: 1.75, tilt: 1.15,
    step(p, i, h) {
      const x = p[i];
      const y = p[i + 1];
      const z = p[i + 2];
      p[i] += ((z - 0.7) * x - 3.5 * y) * h;
      p[i + 1] += (3.5 * x + (z - 0.7) * y) * h;
      p[i + 2] += (0.6 + 0.95 * z - (z * z * z) / 3 - (x * x + y * y) * (1 + 0.25 * z) + 0.1 * z * x * x * x) * h;
    },
  },
  {
    id: "halvorsen", h: 0.0032, start: [-1.48, -1.51, 2.04], center: [-2.5, -2.5, -2.5], size: 11, tilt: 0.62,
    step(p, i, h) {
      const x = p[i];
      const y = p[i + 1];
      const z = p[i + 2];
      p[i] += (-1.4 * x - 4 * y - 4 * z - y * y) * h;
      p[i + 1] += (-1.4 * y - 4 * z - 4 * x - z * z) * h;
      p[i + 2] += (-1.4 * z - 4 * x - 4 * y - x * x) * h;
    },
  },
  {
    id: "lorenz", h: 0.004, start: [1, 1, 20], center: [0, 0, 25], size: 27, tilt: 1.5,
    step(p, i, h) {
      const x = p[i];
      const y = p[i + 1];
      const z = p[i + 2];
      p[i] += 10 * (y - x) * h;
      p[i + 1] += (x * (28 - z) - y) * h;
      p[i + 2] += (x * y - (8 / 3) * z) * h;
    },
  },
];

// 沿一条轨道取 count 个相邻的点，再各自往前走，整朵云就一直停在吸引子上流动
export function orbit(attractor, count) {
  const points = new Float32Array(count * 3);
  const p = [...attractor.start];
  for (let i = 0; i < 600; i++) attractor.step(p, 0, attractor.h);
  for (let i = 0; i < count; i++) {
    attractor.step(p, 0, attractor.h);
    points.set(p, i * 3);
  }
  return points;
}
