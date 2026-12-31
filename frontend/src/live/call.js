import { isFatal, LOST, micProblem, openaiProblem, SLOW } from "./problems.js";
import { keep } from "./tools.js";

// 一次通话。GPT-Live 边听边说，声音由浏览器和 OpenAI 用 WebRTC 直接来往；
// 它觉得有事要记时发来 session.delegation.created，我们把说过的话交给后端挑（Haiku），记好再告诉它。
// 接法见 https://developers.openai.com/api/docs/guides/live-delegation?delegation-mode=client
const PATIENCE = 20_000; // 多久没接通就算了
const GRACE = 6_000; // 网络抖一下，等它自己接回来
const GATHER = 3_000; // 收集网络地址最多等多久
const HUSH = 900; // 这么久没有新的字，就当这句说完了
const CHECK = 250; // 听到的话隔多久查一次求助
const LATE = 400; // 转写比声音慢一点，等一下再去挑
const LINGER = 2_000; // 挂断后等它结账，最多这么久
const TAIL = 300; // 查求助时往回看多少字

// 局域网的 http 页面里浏览器不给麦克风
export const canTalk = () => Boolean(globalThis.isSecureContext && navigator.mediaDevices?.getUserMedia && globalThis.RTCPeerConnection);

const browser = {
  mic: () => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }),
  peer: () => new RTCPeerConnection(),
};

// 网页要把网络地址一起交出去，等它收集完
const gathered = (peer) =>
  peer.iceGatheringState === "complete" ||
  new Promise((resolve) => {
    const timer = setTimeout(resolve, GATHER);
    peer.onicegatheringstatechange = () => {
      if (peer.iceGatheringState !== "complete") return;
      clearTimeout(timer);
      resolve();
    };
  });

// on: { state(名字), item(记下的事), voices({mic, reply}) 两路声音, end({why, text}) }
//   state：connecting 接通中 | listening 等人说 | hearing 人在说 | speaking AI 在说
//   why：hangup 自己挂的 | limit 到时间 | support 要给求助信息 | error
// 返回 hangup()。end 只会调用一次，那时麦克风已经关掉、AI 的声音也停了。
export function call(api, on, env = browser) {
  let over = false;
  let live = false;
  let mic;
  let peer;
  let events;
  let door;
  let grace;
  let hush;
  let check;
  let work = Promise.resolve(); // 要记的事一件件来
  const timers = [];
  const said = []; // [{me, text}]，只留在内存里
  const noted = []; // 这一通里记过的事

  function shut() {
    if (events) events.onmessage = events.onclose = null;
    events?.close();
    if (peer) peer.onconnectionstatechange = peer.ontrack = null;
    peer?.close();
  }

  function end(why, text = "") {
    if (over) return;
    over = true;
    [...timers, grace, hush, check].forEach(clearTimeout);
    mic?.getTracks().forEach((track) => track.stop());
    if (live && events.readyState === "open") {
      // 说一声再走，OpenAI 才会立刻停止计时
      events.onmessage = ({ data }) => JSON.parse(data).type === "session.closed" && shut();
      events.onclose = null;
      events.send(JSON.stringify({ type: "session.close" }));
      setTimeout(shut, LINGER);
    } else shut();
    on.end({ why, text });
  }

  const tell = (type, id, content) =>
    over || events.readyState !== "open" || events.send(JSON.stringify({ type, event_id: crypto.randomUUID(), delegation_id: id, content }));
  const support = (text) => text && end("support", text);

  function hear(me, text) {
    const last = said.at(-1);
    if (last?.me === me) last.text += text;
    else said.push({ me, text });
    on.state(me ? "hearing" : "speaking");
    clearTimeout(hush);
    hush = setTimeout(() => on.state("listening"), HUSH);
    if (me) check ??= setTimeout(listenFor, CHECK);
  }

  function listenFor() {
    check = undefined;
    const mine = said.filter((one) => one.me).map((one) => one.text).join("").slice(-TAIL);
    api.heard(mine).then((notice) => over || support(notice), () => {});
  }

  async function note(id) {
    tell("session.thinking.append", id, ""); // 不要它先说「我来记一下」
    await new Promise((resolve) => setTimeout(resolve, LATE));
    if (over) return;
    let picked;
    try {
      picked = await api.pick({ said: said.slice(-60).map((one) => ({ ...one, text: one.text.slice(-2000) })), noted });
    } catch (error) {
      return void tell("session.commentary.append", id, `没有记上：${error.message}`);
    }
    if (over) return;
    if (picked.support) return void support(picked.support);
    const done = [];
    for (const one of picked.items) {
      const result = await keep(one, { createItem: api.createItem, noted });
      if (result.item) on.item(result.item); // 挂断以后才记好的，也要让页面知道
      if (over) return;
      if (result.support) return void support(result.support);
      done.push(result.said);
    }
    if (done.length) tell("session.commentary.append", id, done.join("；"));
    else tell("session.thinking.append", id, "没有新的事要记，接着聊就好，不用提这件事。");
  }

  function take(event) {
    switch (event.type) {
      case "session.started":
        if (live) return;
        live = true;
        timers.forEach(clearTimeout);
        timers.push(setTimeout(() => end("limit"), door.seconds * 1000));
        return on.state("listening");
      case "session.input_transcript.delta":
        return hear(true, event.delta);
      case "session.output_transcript.delta":
        return hear(false, event.delta);
      case "session.delegation.created":
        if (event.delegation?.target === "client") work = work.then(() => over || note(event.delegation.id));
        return undefined;
      case "session.closed":
        return event.reason === "expired" ? end("limit") : end("error", LOST);
      case "error":
        return !live || isFatal(event.error?.code) ? end("error", openaiProblem(0, event.error?.code)) : undefined;
      default:
        return undefined;
    }
  }

  async function start() {
    on.state("connecting");
    try {
      mic = await env.mic();
    } catch (error) {
      return end("error", micProblem(error));
    }
    if (over) return mic.getTracks().forEach((track) => track.stop());
    timers.push(setTimeout(() => end("error", SLOW), PATIENCE));

    try {
      peer = env.peer();
      peer.ontrack = ({ track, streams: [reply] }) => on.voices({ mic, reply: reply ?? new MediaStream([track]) });
      peer.onconnectionstatechange = () => {
        clearTimeout(grace);
        if (peer.connectionState === "failed") end("error", LOST);
        if (peer.connectionState === "disconnected") grace = setTimeout(() => end("error", LOST), GRACE);
      };
      mic.getAudioTracks().forEach((track) => peer.addTrack(track, mic));
      events = peer.createDataChannel("oai-events");
      events.onmessage = ({ data }) => over || take(JSON.parse(data));
      events.onclose = () => end("error", LOST);
      await peer.setLocalDescription(await peer.createOffer());
      await gathered(peer);
      if (over) return undefined;
      try {
        door = await api.open(peer.localDescription.sdp);
      } catch (error) {
        return end("error", error.message);
      }
      if (over) return undefined;
      await peer.setRemoteDescription({ type: "answer", sdp: door.sdp });
    } catch {
      end("error", LOST);
    }
    return undefined;
  }

  start();
  return { hangup: () => end("hangup") };
}
