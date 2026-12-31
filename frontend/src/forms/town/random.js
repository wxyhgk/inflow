export { rng } from "../../lib/random.js";

// 固定种子的随机：同一件事每次长得一样。
export function seedOf(item) {
  let h = 2166136261;
  for (const char of `${item.title ?? item.key ?? item.id}`) h = Math.imul(h ^ char.codePointAt(0), 16777619);
  return h >>> 0;
}
