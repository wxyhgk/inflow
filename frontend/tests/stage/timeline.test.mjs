import assert from "node:assert/strict";
import { test } from "node:test";
import * as acts from "../../src/stage/acts/index.js";
import * as layers from "../../src/stage/layers/index.js";
import { files, forms, read, themes } from "../registry.mjs";
import { item, lengthOf, setup } from "./canvas.mjs";

test("每一层、每一幕都符合接口，id 不重复", () => {
  for (const group of [acts, layers]) {
    const all = Object.values(group);
    all.forEach((part) => assert.equal(typeof part.draw, "function", part.id));
    assert.equal(new Set(all.map((part) => part.id)).size, all.length);
  }
  Object.values(acts).forEach((act) => assert.ok(act.seconds > 0, act.id));
});

test("各幕互不引用，引擎和各幕不认识任何一种形式", () => {
  for (const path of files("stage/acts", ".js")) {
    if (path.endsWith("index.js")) continue;
    assert.doesNotMatch(read(path), /from "\.\/|forms\//, path);
  }
  assert.doesNotMatch(read("stage/stage.js"), /from "[^"]*(forms|acts|layers|themes)\//);
});

for (const theme of themes) {
  for (const form of forms) {
    test(`${theme.id} × ${form.id}：从说话演到灯打开，只结束一次`, async () => {
      const { stage, done, run, say } = await setup({ look: theme.tree, form });
      stage.setItems([item(1), item(2)]);
      await say(3);
      run(lengthOf(stage) - 0.3);
      assert.deepEqual(done, []);
      run(1);
      assert.deepEqual(done, [3]);
      assert.deepEqual(stage.items.map((i) => i.id), [1, 2, 3]);
      run(3);
      assert.deepEqual(done, [3]);
    });
  }

  for (const cut of theme.tree.timeline) {
    const { id } = cut.act ?? cut;
    test(`${theme.id}：抽掉「${id}」这一幕也能演完`, async () => {
      const look = { ...theme.tree, timeline: theme.tree.timeline.filter((entry) => entry !== cut) };
      const { stage, done, run, say } = await setup({ look, form: forms[0] });
      stage.setItems([item(1)]);
      await say(2);
      run(lengthOf(stage) + 0.2);
      assert.deepEqual(done, [2]);
      stage.setItems([item(1), item(2), item(3)]); // 从 seed 开始的外部事件也一样
      run(lengthOf(stage) + 0.2);
      assert.deepEqual(done, [2, 3]);
    });
  }
}
