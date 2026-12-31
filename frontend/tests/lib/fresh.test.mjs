import assert from "node:assert/strict";
import test from "node:test";
import { keepFresh } from "../../src/lib/fresh.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("换了新版才刷新一次；断网和忙的时候不刷新", async () => {
  let [version, busy, times] = ["a", false, 0];
  const look = async () => {
    if (!version) throw new Error("断网");
    return version;
  };
  const stop = keepFresh({ look, isBusy: () => busy, reload: () => times++, every: 5, settle: 1 });
  await wait(40);
  version = null;
  await wait(40);
  assert.equal(times, 0);
  [version, busy] = ["b", true];
  await wait(40);
  assert.equal(times, 0);
  busy = false;
  await wait(60);
  assert.equal(times, 1);
  stop();
});
