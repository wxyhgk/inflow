import assert from "node:assert/strict";
import { test } from "node:test";
import { call, canTalk } from "../../src/live/call.js";
import { edge, springy } from "../../src/live/orb.js";
import { loudness } from "../../src/live/sound.js";
import { keep } from "../../src/live/tools.js";
import { themes } from "../registry.mjs";

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const failure = (code, message, name) => Object.assign(new Error(message), { code, name });

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 假的麦克风、连接和后端。over 里可以换掉任何一样。
function setup({ mic, open, pick, createItem, heard } = {}) {
  const log = { states: [], items: [], ends: [], sent: [], made: [], asked: [], offers: [], stopped: 0, closed: 0 };
  const channel = { readyState: "open", send: (text) => log.sent.push(JSON.parse(text)), close: () => log.closed++ };
  const track = { stop: () => log.stopped++ };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  const peer = {
    connectionState: "new",
    iceGatheringState: "complete",
    addTrack() {},
    createDataChannel: (name) => ((channel.name = name), channel),
    createOffer: async () => ({ type: "offer", sdp: "offer" }),
    async setLocalDescription(d) {
      this.localDescription = d;
    },
    async setRemoteDescription(d) {
      this.answer = d;
    },
    close: () => log.closed++,
  };
  const api = {
    open: open ?? (async (sdp) => (log.offers.push(sdp), { sdp: "answer", seconds: 300, support: "求助信息" })),
    heard: heard ?? (async () => null),
    pick: pick ?? (async (talked) => (log.asked.push(structuredClone(talked)), { support: null, items: [{ title: "跑完十公里", done: true }] })),
    createItem: createItem ?? (async (body) => (log.made.push(body), { id: log.made.length, ...body })),
  };
  const line = call(
    api,
    { state: (s) => log.states.push(s), item: (i) => log.items.push(i), voices() {}, end: (e) => log.ends.push(e) },
    { mic: mic ?? (async () => stream), peer: () => peer },
  );
  const say = (event) => channel.onmessage?.({ data: JSON.stringify(event) });
  const hear = (delta) => say({ type: "session.input_transcript.delta", delta });
  const ask = (id = "d1") => say({ type: "session.delegation.created", delegation: { id, target: "client" } });
  return { log, line, channel, peer, say, hear, ask };
}

async function connected(over) {
  const it = setup(over);
  await settle();
  it.say({ type: "session.started" });
  return it;
}

test("接通后听和说跟着走；挂断立刻停掉麦克风，说一声再关连接，只收尾一次", async () => {
  const { log, line, say, hear, channel, peer } = await connected();
  assert.deepEqual([channel.name, log.offers, peer.answer.sdp], ["oai-events", ["offer"], "answer"]);
  hear("你好");
  say({ type: "session.output_transcript.delta", delta: "嗨" });
  assert.deepEqual(log.states, ["connecting", "listening", "hearing", "speaking"]);
  line.hangup();
  line.hangup();
  assert.deepEqual([log.stopped, log.closed, log.ends], [1, 0, [{ why: "hangup", text: "" }]]);
  assert.equal(log.sent.at(-1).type, "session.close");
  say({ type: "session.closed" });
  assert.equal(log.closed, 2);
});

test("它说有事要记：把说过的话交给后端挑，走普通的记事接口，再把结果告诉它；同一件只记一次", async () => {
  const { log, line, say, hear, ask } = await connected();
  hear("我跑完了");
  hear("十公里");
  say({ type: "session.output_transcript.delta", delta: "哇" });
  ask("d1");
  ask("d2");
  await wait(950);
  assert.deepEqual(log.asked[0], { said: [{ me: true, text: "我跑完了十公里" }, { me: false, text: "哇" }], noted: [] });
  assert.deepEqual(log.asked[1].noted, ["跑完十公里"]);
  assert.deepEqual(log.made, [{ title: "跑完十公里", status: "done" }]);
  assert.equal(log.items.length, 1);
  const spoken = log.sent.filter((e) => e.type === "session.commentary.append");
  assert.deepEqual(spoken.map((e) => e.delegation_id), ["d1", "d2"]);
  assert.match(spoken[0].content, /记下了一件做到的事：跑完十公里/);
  assert.match(spoken[1].content, /已经记过/);
  line.hangup();
});

test("没有要记的就安静接着聊；没记上就照实说", async () => {
  const none = await connected({ pick: async () => ({ support: null, items: [] }) });
  none.ask();
  const broken = await connected({ pick: async () => { throw failure("pick_failed", "这会儿没记上。"); } });
  broken.ask();
  await wait(450);
  assert.ok(!none.log.sent.some((e) => e.type === "session.commentary.append"));
  assert.match(broken.log.sent.at(-1).content, /没有记上/);
  [none, broken].forEach(({ line, log }) => (line.hangup(), assert.deepEqual(log.made, [])));
  const refused = await keep({ title: "y", done: false }, { noted: [], createItem: async () => { throw failure("text_too_long", "标题最多 80 个字。"); } });
  assert.deepEqual(refused, { said: "「y」没有记上：标题最多 80 个字。" });
});

test("三条路都会停下来给求助信息：听到的话、挑事时察觉、记事被拦下", async () => {
  const heard = await connected({ heard: async () => "求助信息" });
  heard.hear("x");
  const noticed = await connected({ pick: async () => ({ support: "求助信息", items: [] }) });
  noticed.ask();
  const refused = await connected({ createItem: async () => { throw failure("support_notice", "求助信息"); } });
  refused.ask();
  await wait(450);
  for (const { log } of [heard, noticed, refused]) {
    assert.deepEqual([log.ends, log.stopped], [[{ why: "support", text: "求助信息" }], 1]);
    assert.ok(!log.sent.some((e) => e.type === "session.commentary.append"), "停下以后不再让它说话");
  }
});

for (const [name, over, text] of [
  ["拒绝麦克风", { mic: async () => { throw failure("", "", "NotAllowedError"); } }, "麦克风没有打开，在地址栏旁边允许一下。"],
  ["没有麦克风", { mic: async () => { throw failure("", "", "NotFoundError"); } }, "没有找到麦克风。"],
  ["后端说没接通", { open: async () => { throw failure("live_key", "OpenAI 密钥用不了。"); } }, "OpenAI 密钥用不了。"],
]) {
  test(`${name}：一句短的中文，麦克风没有留着`, async () => {
    const { log } = setup(over);
    await settle();
    assert.deepEqual(log.ends, [{ why: "error", text }]);
    assert.equal(log.stopped, over.mic ? 0 : 1);
  });
}

test("拒绝麦克风时不去建通话；还在等允许就挂断，拿到的麦克风立刻关掉", async () => {
  const refused = setup({ mic: async () => { throw failure("", "", "NotAllowedError"); } });
  await settle();
  assert.deepEqual(refused.log.offers, []);
  let allow;
  let stopped = 0;
  const waiting = setup({ mic: () => new Promise((resolve) => (allow = resolve)) });
  waiting.line.hangup();
  allow({ getTracks: () => [{ stop: () => stopped++ }] });
  await settle();
  assert.deepEqual([stopped, waiting.log.offers, waiting.log.ends.length], [1, [], 1]);
});

test("中途断线、没额度会挂断；小错不会", async () => {
  const lost = await connected();
  lost.peer.connectionState = "failed";
  lost.peer.onconnectionstatechange();
  assert.equal(lost.log.ends[0].text, "断线了，看看网络。");
  const broke = await connected();
  broke.say({ type: "error", error: { code: "unknown_delegation" } });
  assert.deepEqual(broke.log.ends, []);
  broke.say({ type: "error", error: { code: "insufficient_quota" } });
  assert.deepEqual([broke.log.ends[0].text, broke.log.stopped], ["OpenAI 额度用完了。", 1]);
});

test("到时间自己挂断，一直接不通也会放弃", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
  const long = setup();
  await flush();
  long.say({ type: "session.started" });
  t.mock.timers.tick(299_000);
  assert.deepEqual(long.log.ends, []);
  t.mock.timers.tick(1_000);
  assert.deepEqual([long.log.ends[0].why, long.log.stopped], ["limit", 1]);
  const stuck = setup();
  await flush();
  t.mock.timers.tick(20_000);
  assert.deepEqual([stuck.log.ends[0].why, stuck.log.stopped], ["error", 1]);
});

test("没有 https 也不是 localhost 时没有麦克风，不显示入口", () => {
  assert.equal(canTalk(), false);
});

test("圆球：声音越大越鼓，边是闭合的；弹簧会冲过头再停在目标上，每个主题都行", () => {
  const mean = (list) => list.reduce((a, b) => a + b) / list.length;
  assert.ok(mean(edge(0.3, 1)) > mean(edge(0.3, 0)) + 0.1);
  for (const level of [0, 1]) edge(2.7, level).forEach((r) => assert.ok(r > 0.8 && r < 1.45, String(r))); // 画布留的边够用
  for (const { id, motion, index } of themes) {
    const ball = springy(motion.grow);
    let most = 0;
    for (let i = 0; i < 400; i++) most = Math.max(most, ball.to(1, 1 / 60));
    assert.ok(Math.abs(ball.value - 1) < 0.01, id);
    if (motion.grow.stiffness) assert.ok(most > 1.02, `${id} 不弹`);
    assert.match(index, /swatch: \["#[\dA-Fa-f]{6}"/);
  }
  const plain = springy({ time: 0.5 });
  for (let i = 0; i < 400; i++) assert.ok(plain.to(1, 1 / 60) <= 1.001);
});

test("声音大小在 0 到 1 之间，安静是 0", () => {
  assert.equal(loudness(new Float32Array(64)), 0);
  assert.equal(loudness(new Float32Array(64).fill(0.9)), 1);
  const soft = loudness(new Float32Array(64).fill(0.01));
  assert.ok(soft > 0.1 && soft < 0.7);
});
