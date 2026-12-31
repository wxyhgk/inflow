// 弹过的招呼，记在这台设备上
export const SEEN = "lifelist-hellos";

// 同一个招呼的记号；演示重置后 id 会重来，所以带上时间
export const mark = ({ id, created_at }) => `${id}@${created_at}`;

export const isWaiting = (c, path) => c.incoming && c.status === "pending" && path !== `/connections/${c.id}`;

// 这条连接现在有什么新鲜事：{kind: hello 打招呼 | letter 来信 | yes 答应了, mark}，没有就是 null。只提醒真人的。
export function newsOf(c, path) {
  if (path === `/connections/${c.id}`) return null;
  if (isWaiting(c, path)) return { kind: "hello", mark: mark(c) };
  if (!c.real || c.status !== "accepted") return null;
  if (c.letter) return { kind: "letter", mark: `${mark(c)}#${c.letter}` };
  return c.incoming ? null : { kind: "yes", mark: `${mark(c)}+` };
}

// 第一条还没提醒过、也没有正开着的。seen 是提醒过的记号。
export function nextNews(connections, seen, path) {
  for (const c of connections) {
    const news = newsOf(c, path);
    if (news && !seen.includes(news.mark)) return { id: c.id, ...news };
  }
  return undefined;
}

// 按名字排，不按灯数
export const byName = (people) =>
  [...people].sort((a, b) => a.user.display_name.localeCompare(b.user.display_name, "zh") || a.user.id - b.user.id);
