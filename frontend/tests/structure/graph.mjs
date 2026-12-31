import { readdirSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { files, read, SRC } from "../registry.mjs";

// 从源码里读出谁引用了谁。path 是相对 src/ 的路径，src/ 外面的不算。
export const sources = [...files(".", ".js"), ...files(".", ".jsx"), ...files(".", ".mjs")].map(normalize);
const comments = /\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm;
export const imports = new Map(
  sources.map((path) => [
    path,
    [...read(path).replace(comments, "").matchAll(/(?:\bfrom|\bimport)\s*\(?\s*"(\.[^"]+)"/g)]
      .map(([, to]) => normalize(join(dirname(path), to)))
      .filter((to) => !to.startsWith("..")),
  ]),
);
export const folder = (path) => (path.includes("/") ? path.split("/")[0] : path);
export const folders = readdirSync(SRC, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);

// 走得回自己的一圈；没有就返回 null
export function cycle(edges) {
  const state = new Map();
  const walk = (node, trail) => {
    if (state.get(node) === "done") return null;
    if (state.get(node) === "open") return [...trail.slice(trail.indexOf(node)), node];
    state.set(node, "open");
    for (const next of edges.get(node) ?? []) {
      const found = walk(next, [...trail, node]);
      if (found) return found;
    }
    state.set(node, "done");
    return null;
  };
  for (const node of edges.keys()) {
    const found = walk(node, []);
    if (found) return found;
  }
  return null;
}
