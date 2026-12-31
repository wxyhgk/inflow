import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { api } from "../../src/talk/api.js";
import { RATE, wav } from "../../src/lib/record.js";
import { asked, isLast, ROUNDS, withoutQuestions } from "../../src/talk/talk.js";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const rounds = (n) => Array.from({ length: n }, () => [{ role: "user", content: "a" }, { role: "assistant", content: "b" }]).flat();

test("说几轮就收尾，最后一轮请它别再问", () => {
  assert.equal(isLast(rounds(ROUNDS - 2)), false);
  assert.equal(isLast(rounds(ROUNDS - 1)), true);
  assert.ok(ROUNDS <= 5);
  assert.equal(asked("你好", false), "你好");
  assert.match(asked("你好", true), /^你好\n.*不要再提问/);
});

test("收尾的话里去掉问句", () => {
  assert.equal(withoutQuestions("去试试吧。你想哪天去？"), "去试试吧。");
  assert.equal(withoutQuestions("周末就去吧"), "周末就去吧");
  assert.equal(withoutQuestions("你想哪天去？"), "");
  assert.equal(withoutQuestions(""), "");
});

async function talk(status, body) {
  globalThis.fetch = async () => new Response(body, { status });
  const heard = [];
  try {
    return { done: await api.talk("你好", [], (t) => heard.push(t)), heard };
  } catch (error) {
    return { error, heard };
  }
}

test("逐段交出文字；中途出错、断开、排队和没有模型都说得清", async () => {
  const ok = await talk(200, 'data: {"text": "好"}\n\nevent: done\ndata: {"support": true}\n\n');
  assert.deepEqual([ok.heard, ok.done], [["好"], { support: true }]);
  const broken = await talk(200, 'data: {"text": "好"}\n\nevent: error\ndata: {"code": "talk_timeout", "message": "它想得太久了。"}\n\n');
  assert.deepEqual([broken.error.code, broken.error.message], ["talk_timeout", "它想得太久了。"]);
  assert.equal((await talk(200, 'data: {"text": "好"}\n\n')).error.code, "cut_off");
  const busy = await talk(503, JSON.stringify({ detail: { code: "busy", message: "大约 8 秒后再试。" } }));
  assert.deepEqual([busy.error.status, busy.error.message], [503, "大约 8 秒后再试。"]);
  assert.equal((await talk(501, "{}")).error.status, 501);
});

test("录音写成 16 kHz、单声道、16 位的 WAV", async () => {
  const sound = wav(new Float32Array([0, 1, -1, 2]));
  assert.equal(sound.type, "audio/wav");
  const view = new DataView(await sound.arrayBuffer());
  assert.equal(view.byteLength, 44 + 8);
  assert.deepEqual([view.getUint16(22, true), view.getUint32(24, true), view.getUint16(34, true)], [1, RATE, 16]);
  assert.deepEqual([0, 2, 4, 6].map((i) => view.getInt16(44 + i, true)), [0, 32767, -32767, 32767]);
});
