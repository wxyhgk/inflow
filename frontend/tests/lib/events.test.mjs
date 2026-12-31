import assert from "node:assert/strict";
import { test } from "node:test";
import { takeEvents } from "../../src/lib/events.js";

test("一条消息被切在哪里都能拼回来", () => {
  const whole = 'data: {"text": "去"}\n\ndata: {"text": "吧"}\n\nevent: done\ndata: {"support": false}\n\n';
  for (let cut = 0; cut <= whole.length; cut++) {
    const got = [];
    const rest = takeEvents(whole.slice(0, cut), (...e) => got.push(e));
    assert.equal(takeEvents(rest + whole.slice(cut), (...e) => got.push(e)), "");
    assert.deepEqual(got, [["message", { text: "去" }], ["message", { text: "吧" }], ["done", { support: false }]]);
  }
});
