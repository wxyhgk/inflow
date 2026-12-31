// SSE：一段段收进来，凑齐一条就交出去。返回还没凑齐的部分。
export function takeEvents(buffer, onEvent) {
  const parts = buffer.split("\n\n");
  const rest = parts.pop();
  for (const part of parts) {
    const field = (name) => part.split("\n").find((l) => l.startsWith(`${name}: `))?.slice(name.length + 2);
    const data = field("data");
    if (data) onEvent(field("event") ?? "message", JSON.parse(data));
  }
  return rest;
}
