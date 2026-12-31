import { words } from "../layers/words.js";

// 从写着字的地方取 count 个点。返回 [x0, y0, x1, y1…]
export function fromWords(stage, show, count, random) {
  const points = new Float32Array(count * 2);
  const scale = 0.5;
  const c = new OffscreenCanvas(Math.max(1, Math.round(stage.w * scale)), Math.max(1, Math.round(stage.h * scale)));
  const g = c.getContext("2d", { willReadFrequently: true });
  g.scale(scale, scale);
  words.draw({ ...stage, words: show.words, time: Infinity }, g);
  const { data } = g.getImageData(0, 0, c.width, c.height);
  const lit = [];
  for (let i = 3; i < data.length; i += 4) if (data[i] > 90) lit.push((i - 3) / 4);
  for (let i = 0; i < count; i++) {
    const at = lit.length ? lit[Math.floor(random() * lit.length)] : -1;
    points[i * 2] = at < 0 ? stage.orb.x : ((at % c.width) + random()) / scale;
    points[i * 2 + 1] = at < 0 ? stage.orb.y : (Math.floor(at / c.width) + random()) / scale;
  }
  return points;
}

// 景象图里的 count 个点和它们的颜色；图还没加载好时返回 null
export function fromPicture(stage, show, count, random) {
  const image = stage.images.get(show.item.key);
  if (!image) return null;
  const n = 192;
  const g = new OffscreenCanvas(n, n).getContext("2d", { willReadFrequently: true });
  g.drawImage(image, 0, 0, n, n);
  const { data } = g.getImageData(0, 0, n, n);
  const points = new Float32Array(count * 2);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const reach = Math.sqrt(random()) * 0.455;
    const [u, v] = [0.5 + Math.cos(angle) * reach, 0.5 + Math.sin(angle) * reach];
    const at = (Math.floor(v * n) * n + Math.floor(u * n)) * 4;
    points[i * 2] = stage.focus.x + (u - 0.5) * stage.picture * 1.09;
    points[i * 2 + 1] = stage.focus.y + (v - 0.5) * stage.picture * 1.09;
    for (let k = 0; k < 3; k++) colors[i * 3 + k] = data[at + k] / 255;
  }
  return { points, colors };
}

// 给每个点分一个目标，尽量不走交叉的远路：两边都先按 x 切成竖条，条内再按 y 排，同名次的配对。
// 这是最优传输的廉价近似，点再多也只是排序。返回 match[i] = 第 i 个点该去的目标编号。
export function matchClouds(from, to) {
  const order = (points) => {
    const n = points.length / 2;
    const strips = Math.ceil(Math.sqrt(n));
    const sort = (ids, axis) => {
      const keys = new Float64Array(ids.length);
      ids.forEach((id, i) => (keys[i] = Math.round((points[id * 2 + axis] + 20000) * 16) * 1048576 + id));
      return keys.sort().map((key) => key % 1048576);
    };
    const byX = sort(Float64Array.from({ length: n }, (_, i) => i), 0);
    const result = new Uint32Array(n);
    const wide = Math.ceil(n / strips);
    for (let s = 0; s < n; s += wide) result.set(sort(byX.subarray(s, s + wide), 1), s);
    return result;
  };
  const [a, b] = [order(from), order(to)];
  const match = new Uint32Array(a.length);
  a.forEach((id, rank) => (match[id] = b[rank]));
  return match;
}
