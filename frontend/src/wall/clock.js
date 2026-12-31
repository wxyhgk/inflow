// 和服务对表：取来回最快的一次，误差最多是那次来回的一半。
export const local = () => performance.timeOrigin + performance.now();

export function offsetFrom(samples) {
  const best = samples.reduce((a, b) => (b.back - b.sent < a.back - a.sent ? b : a));
  return best.now - (best.sent + best.back) / 2;
}

export async function measure(ask, times = 6) {
  const samples = [];
  for (let i = 0; i < times; i++) {
    const sent = local();
    const { now } = await ask();
    samples.push({ sent, now, back: local() });
  }
  return offsetFrom(samples);
}
