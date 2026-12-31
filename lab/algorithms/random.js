// 固定种子的随机：同一件事每次长得一样。
export function seedOf(item) {
  let h = 2166136261;
  for (const char of `${item.title ?? item.key ?? item.id}`) h = Math.imul(h ^ char.codePointAt(0), 16777619);
  return h >>> 0;
}

// mulberry32（公有领域的写法）
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
