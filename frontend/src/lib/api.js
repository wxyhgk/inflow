import { takeEvents } from "./events.js";

// 各方法成功时返回契约 §3 的 JSON 原样（204 返回 null），失败抛 ApiError。
export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

// 服务不认识这台设备（没加入过，或演示被重置）时，不管哪个请求先碰到，都从这里通知一次。
let onStranger = () => {};
export const whenStranger = (callback) => {
  onStranger = callback;
};

const FIELD_NAMES = {
  name: "名字",
  title: "标题",
  note: "备注",
  target_year: "年份",
  regret_level: "遗憾程度",
  answer: "回答",
  statement: "这句话",
  share_note: "给对方看的一句话",
  message: "留言",
  body: "消息",
  text: "内容",
  samples: "语气样例",
  allowed_topics: "可聊的话题",
  audience: "开放范围",
  acknowledged: "知情确认",
};

// 后端的校验提示是英文，这里换成能照着改的中文。
function describeInvalid({ type = "", loc = [], msg = "", ctx = {} }) {
  const key = loc.findLast((part) => typeof part === "string" && part !== "body") ?? loc.at(-1);
  const name = FIELD_NAMES[key] ?? "填写的内容";
  if (type === "missing" || type === "string_too_short") return `${name}不能为空`;
  if (type === "string_too_long") return `${name}最多 ${ctx.max_length} 个字`;
  if (type === "too_short") return `${name}至少要 ${ctx.min_length} 条`;
  if (type === "too_long") return `${name}最多 ${ctx.max_length} 条`;
  const own = msg.replace(/^(Value|Assertion) error, /, "");
  if (/[\u4e00-\u9fff]/.test(own)) return own.replace(/。$/, "");
  return `${name}不符合要求`;
}

function toError(status, payload) {
  const detail = payload?.detail;
  if (Array.isArray(detail) && detail.length) {
    const lines = [...new Set(detail.map(describeInvalid))];
    return new ApiError(status, "invalid", `${lines.join("；")}。`);
  }
  if (detail?.message) return new ApiError(status, detail.code ?? "error", detail.message);
  if (status === 404) return new ApiError(status, "not_found", "没有找到这项内容。");
  if (status >= 500) return new ApiError(status, "server_error", "本地服务出错了，请稍后再试。");
  return new ApiError(status, "error", `请求没有成功（${status}）。`);
}

async function request(method, path, body) {
  let response;
  let text;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body && { "Content-Type": body instanceof Blob ? body.type : "application/json" },
      body: body instanceof Blob ? body : JSON.stringify(body),
    });
    text = await response.text();
  } catch {
    throw new ApiError(0, "offline", "连不上，看看 Wi-Fi，过一会儿再试。");
  }
  if (response.ok && !text) return null;

  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    if (response.ok) throw new ApiError(response.status, "bad_response", "本地服务返回的内容无法读取。");
  }
  if (!response.ok) {
    const error = toError(response.status, payload);
    if (error.code === "join_first") onStranger(error);
    throw error;
  }
  return payload;
}

// 一段一段返回的接口（SSE）：每段文字交给 onText，结束时返回最后那条的内容。
export async function stream(path, body, onText, signal) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    if (response.ok) {
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let done;
      let failed;
      let rest = "";
      for (let part = await reader.read(); !part.done; part = await reader.read()) {
        rest = takeEvents(rest + part.value, (name, data) => {
          if (name === "done") done = data;
          else if (name === "error") failed = data;
          else onText(data.text);
        });
      }
      if (done) return done;
      throw new ApiError(502, failed?.code ?? "cut_off", failed?.message ?? "说到一半断开了。");
    }
  } catch (error) {
    if (error instanceof ApiError || signal?.aborted) throw error;
    throw new ApiError(0, "offline", "现在连不上这台电脑。");
  }
  throw toError(response.status, await response.json().catch(() => null));
}

export const get = (path) => request("GET", path);
export const post = (path, body) => request("POST", path, body);
export const put = (path, body) => request("PUT", path, body);
export const patch = (path, body) => request("PATCH", path, body);
export const del = (path) => request("DELETE", path);

export function query(params) {
  const given = Object.entries(params).filter(([, value]) => value != null && value !== "");
  return given.length ? `?${new URLSearchParams(given)}` : "";
}

// 两个以上功能都要用的接口。只有一个功能用的，写在那个功能自己的 api.js 里。
export const api = {
  health: () => get("/health"),
  meta: () => get("/meta"),
  me: () => get("/me"),
  listItems: ({ status, year } = {}) => get(`/items${query({ status, year })}`),
  regrets: () => get("/items/regrets"),
  createItem: (b) => post("/items", b),
  updateItem: (id, b) => patch(`/items/${id}`, b),
  deleteItem: (id) => del(`/items/${id}`),
  startExploration: (itemId) => post("/explorations", { item_id: itemId }),
  getExploration: (id) => get(`/explorations/${id}`),
  connections: () => get("/connections"),
  nearby: () => get("/nearby"),
  neighbours: async () => (await get("/neighbours")).neighbours,
  bonds: async () => (await get("/bonds")).bonds,
  myLink: () => get("/mylink"), // {id, url, borrowed}：url 后面可以直接接 #/wall/四位数；没开局域网是 null
};
