// 没有服务器的演示版：页面照旧发请求，在这里就地回答。数据全是虚构的，只留在这个标签页里。
// 规则和预写的回信由 seed.py 从后端导出，不在这里另编一套。
import scenes from "../../shared/scenes.json";
import seed from "./seed.json";
import * as here from "./walls.js";

const { Refused } = here;
const copy = (value) => structuredClone(value);
const KEPT = "inflow.demo";
const inside = window.parent !== window; // 拼屏演示里的一台「手机」
if (!inside) window.inflowWalls = here;
const hub = inside ? window.parent.inflowWalls : here;

const fresh = () => ({ items: copy(seed.items), explorations: [], profiles: [], connections: [], deeps: [], next: 1000 });
let state = fresh();
try {
  state = JSON.parse(sessionStorage.getItem(KEPT)) ?? state;
} catch {
  // 存坏了就从头开始
}
const keep = () => {
  if (inside) return;
  const items = state.items.map((item) => ({ ...item, media: [] })); // 照片只在打开期间留着
  try {
    sessionStorage.setItem(KEPT, JSON.stringify({ ...state, items }));
  } catch {
    // 存不下就只留在内存里
  }
};

const labels = (list) => Object.fromEntries(list.map((one) => [one.key, one]));
const NEEDS = labels(seed.meta.needs);
const ACTIVITIES = labels(seed.meta.activities);
const tag = (book, key) => (key ? { key, label: book[key].label } : null);
const at = () => new Date().toISOString();
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const lost = (what) => new Refused(404, "not_found", `没有找到${what}。`);
const one = (list, id, what) => {
  const found = list.find((x) => x.id === Number(id));
  if (!found) throw lost(what);
  return found;
};

// ---------- 听懂一句话 ----------
function sceneOf(title) {
  let icon = "sprout";
  let length = 0;
  for (const { key, words } of scenes) for (const word of words) if (word.length > length && title.includes(word)) [icon, length] = [key, word.length];
  const clue = (options) => Object.keys(options).find((key) => options[key].some((word) => title.includes(word))) ?? null;
  return { icon, ...Object.fromEntries(Object.entries(seed.clues).map(([name, options]) => [name, clue(options)])), source: "keywords" };
}
const SUPPORT = new RegExp(seed.needs.support, "i");
const NEGATED = new RegExp(seed.needs.negated);
const RULES = Object.fromEntries(Object.entries(seed.needs.phrases).map(([key, list]) => [key, list.map((p) => new RegExp(p, "g"))]));
const needsSupport = (text) => SUPPORT.test(text.replace(/\s+/g, ""));
function infer(texts) {
  const hits = Object.keys(NEEDS).map((key) => {
    const evidence = [];
    let total = 0;
    for (const part of texts.flatMap((text) => text.match(/[^，。！？；、,.!?;…\n\r]+/g) ?? [])) {
      const found = RULES[key].flatMap((rule) => [...part.matchAll(rule)]).filter((m) => !NEGATED.test(part.slice(0, m.index)));
      if (!found.length) continue;
      total += found.length;
      const said = part.trim().length > 40 ? part.slice(Math.max(0, found[0].index - 12), found[0].index + found[0][0].length + 12).trim() : part.trim();
      if (!evidence.includes(said)) evidence.push(said);
    }
    return { key, evidence, total };
  });
  return hits.sort((a, b) => b.evidence.length - a.evidence.length || b.total - a.total).slice(0, 3).map(({ key, evidence }) => ({
    need_key: key, label: NEEDS[key].label, description: NEEDS[key].description,
    reason: evidence.length ? seed.needs.reasons[key] : seed.needs.none, evidence: evidence.slice(0, 3),
  }));
}
const careful = (...texts) => {
  if (needsSupport(texts.join("\n"))) throw new Refused(422, "support_notice", seed.needs.notice);
};
const text = (value, limit, what) => {
  const clean = (value ?? "").trim();
  if (!clean) throw new Refused(422, "text_required", `${what}不能为空。`);
  if (clean.length > limit) throw new Refused(422, "text_too_long", `${what}最多 ${limit} 个字。`);
  return clean;
};

// ---------- 清单和探索 ----------
function itemOf(item) {
  const e = state.explorations.findLast((x) => x.item_id === item.id && x.status !== "abandoned");
  return { ...item, exploration: e ? { id: e.id, status: e.status, need: tag(NEEDS, e.need) } : null };
}
const listed = () => [...state.items].sort((a, b) =>
  (a.status === "done") - (b.status === "done") || b.regret_level - a.regret_level || (b.completed_on ?? "").localeCompare(a.completed_on ?? "") || b.id - a.id).map(itemOf);
const YEAR = seed.meta.year;
function regrets() {
  for (const year of [YEAR, YEAR - 1]) {
    const items = listed().filter((i) => i.status === "open" && i.target_year === year && i.regret_level >= 1);
    if (items.length) return { year: YEAR, from_year: year, items };
  }
  return { year: YEAR, from_year: YEAR, items: [] };
}
const summary = () => ({
  done: state.items.filter((i) => i.status === "done").length,
  open: state.items.filter((i) => i.status === "open").length,
  regrets_this_year: regrets().items.length,
});
function explorationOf(e) {
  const item = one(state.items, e.item_id, "事项");
  const asking = e.status === "active" && !e.support && e.step <= 3;
  return {
    id: e.id, item_id: item.id, item_title: item.title, activity_key: item.activity_key, status: e.status, step: e.step, total_steps: 3,
    question: asking ? seed.questions[e.step].replaceAll("{title}", item.title) : null,
    answers: e.answers, candidates: e.candidates, confirmed_need: tag(NEEDS, e.need), statement: e.statement, support_notice: e.support ? seed.needs.notice : null,
  };
}

// ---------- 连接 ----------
const personOf = (id) => {
  const { done, ...person } = seed.people[id];
  return person;
};
const deepOf = (c) => state.deeps.findLast((d) => d.connection_id === c.id);
const connectionOf = (c) => ({
  id: c.id, other: personOf(c.person), real: false, incoming: false, activity: tag(ACTIVITIES, c.activity), need: tag(NEEDS, c.need),
  status: c.status, message: c.message, created_at: c.created_at, letter: null, deep_link_status: deepOf(c)?.status ?? null, twin_available: false,
});
const theirs = (c, layer) => (layer === 1 ? seed.deep.small[c.activity] : (layer === 2 ? seed.deep.meaning : seed.deep.company)[c.need]);
const deepView = (d) => {
  const c = one(state.connections, d.connection_id, "连接");
  return {
    id: d.id, connection_id: c.id, status: d.status, layer: d.answers.length + 1, total_layers: 3,
    layers: seed.deep.layers.map(([title, prompt], i) => ({
      layer: i + 1, title, prompt: prompt.replace("{activity}", ACTIVITIES[c.activity].label),
      my_answer: d.answers[i] ?? null, their_answer: d.answers[i] ? theirs(c, i + 1) : null,
    })),
    first_step: d.first_step, simulated: true, incoming: false,
  };
};
const profileOf = (p) => ({ id: p.id, exploration_id: p.exploration_id, activity: tag(ACTIVITIES, p.activity_key), need: tag(NEEDS, p.need_key), share_note: p.share_note, active: p.active });

const NOTHING = { "/bonds": { bonds: [] }, "/nearby": { people: [], same_wish: 0 }, "/bots": { platforms: [] }, "/live": { ready: false }, "/door": { url: null, people: [] }, "/mylink": { id: "", url: null, borrowed: false } };

function answer(method, path, query, body) {
  const [, root, id, act] = path.split("/");
  const key = `${method} /${root}${id === undefined ? "" : "/:id"}${act === undefined ? "" : `/${act}`}`;
  if (method === "GET" && NOTHING[path]) return NOTHING[path];
  if (root === "walls" || root === "shows") {
    const mine = () => listed().filter((i) => i.status === "done").map((i) => ({ id: i.id, icon: i.scene.icon }));
    return hub.handle(method, path, body, seed.me, mine);
  }
  if (path === "/health" || path === "/meta" || path === "/me" || path === "/quotes/today") {
    if (method === "GET") return seed[path.slice(1)];
  }
  if (path === "/items/regrets") return regrets();
  if (path === "/matches/profiles") return { profiles: state.profiles.map(profileOf).reverse() };
  if (path === "/matches/profile") {
    const e = one(state.explorations, body.exploration_id, "探索");
    const activity = one(state.items, e.item_id, "事项").activity_key;
    if (e.status !== "confirmed") throw new Refused(409, "not_confirmed", "请先完成探索，并确认你的需求。");
    if (!activity) throw new Refused(409, "activity_required", "请先在清单里为这件事选择一个活动，才能找到想做同一件事的人。");
    let p = state.profiles.find((x) => x.exploration_id === e.id);
    if (!p) state.profiles.push((p = { id: state.next++, exploration_id: e.id }));
    Object.assign(p, { activity_key: activity, need_key: e.need, share_note: body.share_note ?? "", active: body.active });
    return profileOf(p);
  }
  if (path === "/demo/reset") {
    state = fresh();
    return { ok: true };
  }
  switch (key) {
    case "GET /neighbours":
      return { neighbours: state.connections.filter((c) => c.status === "accepted").map((c) => ({ id: c.person, name: seed.people[c.person].display_name, tie: "friend", tie_id: c.id, count: seed.people[c.person].done, things: null })).reverse() };
    case "GET /items":
      return { items: listed().filter((i) => (!query.get("status") || i.status === query.get("status")) && (!query.get("year") || i.target_year === Number(query.get("year")))), summary: summary() };
    case "POST /items": {
      careful(body.title, body.note ?? "");
      const title = text(body.title, 80, "标题");
      const done = body.status === "done";
      const item = {
        id: state.next++, title, note: (body.note ?? "").trim(), status: done ? "done" : "open", regret_level: done ? 0 : (body.regret_level ?? 0),
        target_year: body.target_year ?? YEAR, activity_key: body.activity_key ?? null, activity_label: ACTIVITIES[body.activity_key]?.label ?? null,
        completed_on: done ? today() : null, created_at: at(), scene: sceneOf(title), media: [],
      };
      state.items.push(item);
      return itemOf(item);
    }
    case "PATCH /items/:id": {
      const item = one(state.items, id, "事项");
      careful(body.title ?? "", body.note ?? "");
      if (body.title !== undefined) body.title = text(body.title, 80, "标题");
      Object.assign(item, body);
      const done = item.status === "done";
      Object.assign(item, { scene: sceneOf(item.title), activity_label: ACTIVITIES[item.activity_key]?.label ?? null, completed_on: done ? (item.completed_on ?? today()) : null });
      if (done) item.regret_level = 0;
      return itemOf(item);
    }
    case "DELETE /items/:id":
      one(state.items, id, "事项");
      state.items = state.items.filter((i) => i.id !== Number(id));
      state.explorations = state.explorations.filter((e) => e.item_id !== Number(id));
      state.profiles = state.profiles.filter((p) => state.explorations.some((e) => e.id === p.exploration_id));
      return null;
    case "GET /items/:id/quote": {
      const quote = seed.quotes[one(state.items, id, "事项").scene.icon] ?? null;
      return { quote: quote && (query.get("skip") ?? "").split(",").includes(quote.id) ? null : quote };
    }
    case "POST /items/:id/media": {
      const media = { id: state.next++, kind: body.type.startsWith("video") ? "video" : "image", mime: body.type, url: URL.createObjectURL(body), caption: query.get("caption") ?? "", credit: "", source_url: "" };
      one(state.items, id, "事项").media.push(media);
      return media;
    }
    case "DELETE /media/:id":
      for (const item of state.items) item.media = item.media.filter((m) => m.id !== Number(id));
      return null;
    case "POST /explorations": {
      const item = itemOf(one(state.items, body.item_id, "事项"));
      if (item.status !== "open") throw new Refused(409, "item_done", "这件事已经完成了，不需要再从遗憾出发。");
      if (item.exploration) return explorationOf(one(state.explorations, item.exploration.id, "探索"));
      const e = { id: state.next++, item_id: item.id, status: "active", step: 1, answers: [], candidates: [], need: null, statement: "", support: needsSupport(`${item.title}。${item.note}`) };
      state.explorations.push(e);
      return explorationOf(e);
    }
    case "GET /explorations/:id":
      return explorationOf(one(state.explorations, id, "探索"));
    case "POST /explorations/:id/answers": {
      const e = one(state.explorations, id, "探索");
      const { question } = explorationOf(e);
      if (!question) throw new Refused(409, "answers_complete", "三个问题都答完了，请确认你的需求。");
      const said = text(body.answer, 1000, "回答");
      e.answers.push({ step: e.step, question, answer: said });
      if (needsSupport(said)) e.support = true;
      else {
        if (e.step === 3) e.candidates = infer(e.answers.map((a) => a.answer));
        e.step += 1;
      }
      return explorationOf(e);
    }
    case "POST /explorations/:id/confirm": {
      const e = one(state.explorations, id, "探索");
      if (e.support) throw new Refused(409, "support_first", "探索已经停下。请先联系你信任的人或当地的紧急服务。");
      if (e.step <= 3) throw new Refused(409, "answers_incomplete", "先回答完三个问题，再确认需求。");
      const statement = (body.statement ?? "").trim();
      if (needsSupport(statement)) Object.assign(e, { statement, support: true });
      else Object.assign(e, { status: "confirmed", need: body.need_key, statement });
      return explorationOf(e);
    }
    case "POST /explorations/:id/abandon": {
      const e = one(state.explorations, id, "探索");
      e.status = "abandoned";
      return explorationOf(e);
    }
    case "GET /matches": {
      const p = state.profiles.find((x) => x.exploration_id === Number(query.get("exploration_id")));
      const matches = !p?.active ? [] : seed.profiles.filter((o) => o.activity_key === p.activity_key && o.need_key === p.need_key).map((o) => {
        const c = state.connections.findLast((x) => x.person === o.user_id);
        return { user: personOf(o.user_id), activity: tag(ACTIVITIES, o.activity_key), need: tag(NEEDS, o.need_key), share_note: o.share_note, twin_available: false, real: false, connection: c ? { id: c.id, status: c.status } : null };
      });
      return { profile: p ? profileOf(p) : null, matches, rule: seed.rule, simulated: true };
    }
    case "GET /connections":
      return { connections: state.connections.map(connectionOf).reverse() };
    case "POST /connections": {
      const c = { id: state.next++, person: body.target_user_id, activity: body.activity_key, need: body.need_key, status: "pending", message: (body.message ?? "").trim(), created_at: at(), letters: [] };
      state.connections.push(c);
      return connectionOf(c);
    }
    case "GET /connections/:id":
      return connectionOf(one(state.connections, id, "连接"));
    case "POST /connections/:id/simulate-response":
    case "POST /connections/:id/close": {
      const c = one(state.connections, id, "连接");
      c.status = act === "close" ? "closed" : body.accept ? "accepted" : "declined";
      const deep = deepOf(c);
      if (act === "close" && deep && deep.status !== "declined") deep.status = "ended";
      return connectionOf(c);
    }
    case "GET /connections/:id/messages":
      return { messages: one(state.connections, id, "连接").letters };
    case "POST /connections/:id/messages": {
      const c = one(state.connections, id, "连接");
      const script = [seed.replies.activity[c.activity][0], seed.replies.need[c.need][0], seed.replies.activity[c.activity][1], seed.replies.need[c.need][1]];
      const round = c.letters.filter((l) => l.simulated).length;
      const letter = (mine, words) => ({ id: state.next++, sender_id: mine ? seed.me.id : c.person, mine, body: words, simulated: !mine, created_at: at() });
      const message = letter(true, text(body.body, 1000, "消息"));
      const simulated_reply = needsSupport(message.body) ? null : letter(false, script[round] ?? seed.replies.last);
      c.letters.push(message, ...(simulated_reply ? [simulated_reply] : []));
      return { message, simulated_reply };
    }
    case "GET /connections/:id/deep-link": {
      const d = deepOf(one(state.connections, id, "连接"));
      return { deep_link: d ? deepView(d) : null };
    }
    case "POST /connections/:id/deep-link": {
      const d = { id: state.next++, connection_id: one(state.connections, id, "连接").id, status: "invited", answers: [], first_step: "" };
      state.deeps.push(d);
      return deepView(d);
    }
    case "POST /deep-links/:id/simulate-response":
    case "POST /deep-links/:id/answers":
    case "PUT /deep-links/:id/first-step":
    case "POST /deep-links/:id/end": {
      const d = one(state.deeps, id, "深度链接");
      if (act === "simulate-response") d.status = body.accept ? "active" : "declined";
      if (act === "answers") d.answers.push(text(body.answer, 1000, "回答"));
      if (act === "first-step") d.first_step = text(body.text, 200, "内容");
      if (act === "end") d.status = "ended";
      return deepView(d);
    }
    case "POST /listen":
    case "POST /live/:id":
      throw new Refused(501, "web_demo", "网页演示版听不了。");
    default:
      throw new Refused(404, "web_demo", "网页演示版没有这一项。");
  }
}

// ---------- 接到页面上 ----------
// 这里没有听写，就不要麦克风：首页直接变成「点一下，写下来」
Object.defineProperty(navigator, "mediaDevices", { value: undefined, configurable: true });
const listeners = new Set();
const json = (status, value) => new Response(value === null ? null : JSON.stringify(value), { status: value === null ? 204 : status, headers: { "Content-Type": "application/json" } });
const real = window.fetch.bind(window);
window.fetch = async (input, options = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url, "http://demo");
  if (url.pathname === "/app.js") return new Response(""); // 不用等电脑换新版
  if (!url.pathname.startsWith("/api/")) return real(input, options);
  const method = options.method ?? "GET";
  const body = typeof options.body === "string" ? JSON.parse(options.body) : options.body;
  try {
    const value = answer(method, url.pathname.slice(4), url.searchParams, body);
    if (method !== "GET" && !/^\/api\/(walls|shows)/.test(url.pathname)) {
      keep();
      for (const hear of listeners) setTimeout(hear, 0);
    }
    return json(method === "POST" ? 201 : 200, value === null ? null : copy(value));
  } catch (error) {
    if (!(error instanceof Refused) && !error.status) console.error(error);
    return json(error.status ?? 500, { detail: { code: error.code ?? "server_error", message: error.status ? error.message : "这一步没有成功，刷新再试。" } });
  }
};

window.EventSource = class extends EventTarget {
  static CLOSED = 2;
  readyState = 1;
  constructor(url) {
    super();
    const say = (name, data) => queueMicrotask(() => this.readyState === 1 && this.dispatchEvent(new MessageEvent(name, { data })));
    const wall = url.match(/\/walls\/(\d{4})\/devices\/([^/]+)\/events$/);
    if (wall) {
      setTimeout(() => {
        if (this.readyState !== 1) return;
        this.stop = hub.listen(wall[1], wall[2], say);
        if (this.stop) return;
        this.readyState = 2;
        this.onerror?.();
      }, 0);
    } else {
      const hear = () => say("change", "{}");
      listeners.add(hear);
      this.stop = () => listeners.delete(hear);
    }
  }
  close() {
    this.readyState = 2;
    this.stop?.();
    this.stop = null;
  }
};
