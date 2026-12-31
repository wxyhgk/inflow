import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { choice } from "../../src/lib/choice.js";

const OPTIONS = [{ id: "a" }, { id: "b" }];
const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
afterEach(() => {
  if (original) Object.defineProperty(globalThis, "localStorage", original);
  else delete globalThis.localStorage;
});

function storage(saved) {
  const value = { getItem: () => saved, setItem: (_, next) => (saved = next) };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value });
}

test("记住选过的；记住的值不存在时回到第一项", () => {
  storage("b");
  assert.equal(choice("k", OPTIONS).get().id, "b");
  storage("删掉的主题");
  const chosen = choice("k", OPTIONS);
  assert.equal(chosen.get().id, "a");
  chosen.set("b");
  assert.equal(choice("k", OPTIONS).get().id, "b");
});

test("浏览器不让存时仍然可以切换", () => {
  const refuse = () => {
    throw new Error("不允许");
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: refuse, setItem: refuse } });
  const chosen = choice("k", OPTIONS);
  chosen.set("b");
  assert.equal(chosen.get().id, "b");
});
