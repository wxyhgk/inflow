import assert from "node:assert/strict";
import { test } from "node:test";
import { isNight, setSky, sky, skyAt, skyNow, takeSky, toneOf, watchSky, weatherOf } from "../../src/lib/sky.js";

test("白天亮、夜里黑、早晚有霞光；主题可以把钟点定死", () => {
  assert.equal(skyAt(12).night, 0);
  assert.equal(skyAt(23).night, 1);
  assert.ok(skyAt(6.3).warm > 0.6 && skyAt(17.7).warm > 0.6);
  const noon = new Date(2027, 0, 1, 12, 30);
  assert.equal(skyNow(undefined, noon).hour, 12.5);
  assert.equal(skyNow(21, noon).hour, 21);
  assert.equal(weatherOf(noon), weatherOf(new Date(2027, 0, 1, 3)));
});

test("画面临时接管天色，用完还回去", () => {
  let told = 0;
  const stop = watchSky(() => told++);
  setSky(toneOf({ hour: 12, weather: "clear" }));
  takeSky({ ...sky(), night: 1 });
  assert.ok(isNight());
  setSky(toneOf({ hour: 13, weather: "snow" }));
  assert.ok(isNight());
  takeSky(null);
  assert.equal(isNight(), false);
  assert.equal(sky().snow, 1);
  assert.equal(told, 4);
  stop();
});
