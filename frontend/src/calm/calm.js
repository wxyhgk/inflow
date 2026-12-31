// 回来时轻轻问一次：问不问、问哪一件。
export const ASKED = "lifelist-asked";

// 这台设备当地的日期，2026-12-31
export const dayOf = (date) => new Date(date).toLocaleDateString("sv");

// 从到了年份、今天之前就记下的事里挑一件，每天轮着来，不总挑最遗憾的那件。没有合适的返回 null。
// asked 是上次问的 {who, day}；同一个人一天只问一次，不管有没有回答。
export function toAsk({ items, year, who, asked, now = Date.now() }) {
  const today = dayOf(now);
  if (asked?.who === who && asked.day === today) return null;
  const waiting = items
    .filter((i) => i.status === "open" && i.target_year <= year && dayOf(i.created_at) < today)
    .sort((a, b) => a.id - b.id);
  return waiting[Math.floor(Date.parse(today) / 86_400_000) % waiting.length] ?? null;
}
