// 整部片子按拍子排：110 BPM，102 拍（约 55.6 秒）。拍子就是实际的拍，没有停顿。
// 画面和音乐（cues.json）用同一张表。
export const BEAT = 60 / 110;
export const BEATS = 102;
export const LONG = BEAT * BEATS;
export const beat = (n) => n * BEAT;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => ((k = clamp(k)), k * k * (3 - 2 * k));
export const span = (t, a, b) => clamp((t - a) / (b - a));

// 弹簧：t 秒后走到哪（0→1，会冲过头）。f 是快慢，z 越小越弹
export function spring(t, f = 1.9, z = 0.45) {
  if (t <= 0) return 0;
  const w = f * Math.PI * 2;
  const d = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t));
}

// 一个数一路被弹簧拉着走，换目标时速度接得上。keys = [[第几拍, 目标, 快慢, 弹不弹]…]
const RATE = 240;
export function track(keys, log = false) {
  const n = Math.ceil(LONG * RATE) + 2;
  const out = new Float64Array(n);
  const go = (v) => (log ? Math.log(v) : v);
  let [at, speed, k] = [go(keys[0][1]), 0, 0];
  for (let i = 0; i < n; i++) {
    out[i] = log ? Math.exp(at) : at;
    while (k + 1 < keys.length && i / RATE >= beat(keys[k + 1][0])) k++;
    const [, goal, f = 0.6, z = 0.85] = keys[k];
    const w = f * Math.PI * 2;
    for (let q = 0; q < 4; q++) {
      speed += ((go(goal) - at) * w * w - 2 * z * w * speed) / RATE / 4;
      at += speed / RATE / 4;
    }
  }
  return (t) => {
    const x = clamp(t * RATE, 0, n - 2);
    const i = Math.floor(x);
    return lerp(out[i], out[i + 1], x - i);
  };
}
export const chance = (n) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
