const halton = (index, base) => {
  let [result, fraction] = [0, 1];
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    fraction /= base;
    result += fraction * (i % base);
  }
  return result;
};

// 固定的伪随机：同一件事每次打开都在同一个位置。
export const chance = (n) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

// 在椭圆 {y, rx, ry} 里找一个不挤着 taken 的位置。from 是上一次返回的 next。
export function place(taken, from, area) {
  let gap = 0.205;
  for (let n = from; ; n++) {
    const angle = halton(n, 2) * Math.PI * 2;
    const reach = Math.sqrt(0.12 + 0.88 * halton(n, 3));
    const spot = { x: Math.cos(angle) * reach * area.rx, y: area.y + Math.sin(angle) * reach * area.ry };
    if (taken.every((t) => Math.hypot(t.x - spot.x, t.y - spot.y) > gap)) return { spot, next: n + 1 };
    gap *= 0.985; // 事情越多，挨得越密
  }
}
