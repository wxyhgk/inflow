import assert from "node:assert/strict";
import { test } from "node:test";
import { startSensors } from "../../src/wall/sensors/index.js";

test("感应能传暗号、报位置；用不了和坏掉的不影响别的", (t) => {
  t.mock.method(console, "warn", () => {});
  const said = [];
  const found = [];
  const log = [];
  const good = {
    id: "good",
    ready: () => true,
    start: (link) => {
      link.say("我在这");
      return { hear: (from) => link.found({ to: from, dx: 200 }), stop: () => log.push("停") };
    },
  };
  const broken = { id: "broken", ready: () => true, start: () => { throw new Error("坏了"); } };
  const absent = { id: "absent", ready: () => false, start: () => log.push("不该启动") };
  const running = startSensors({ me: "a", say: (d) => said.push(d), found: (f) => found.push(f) }, [broken, absent, good]);
  running.hear("b", "我在这");
  running.stop();
  assert.deepEqual([said, found, log], [["我在这"], [{ to: "b", dx: 200 }], ["停"]]);
  assert.equal(console.warn.mock.callCount(), 1);
});
