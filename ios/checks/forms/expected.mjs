// 用前端的实现算出标准答案。前端正在把它移到 forms/ 下，两处都找。
import { existsSync } from "node:fs";
const file = ["forms/tree/growth.js", "forms/tree/index.js", "tree/growth.js"]
  .map((path) => new URL(`../../../frontend/src/${path}`, import.meta.url))
  .find((url) => existsSync(url));
const { growTree } = await import(file);
console.log(JSON.stringify([0, 1, 6, 17, 40, 80].map((count) => {
  const { nodes, branches } = growTree(count);
  return { count, nodes: nodes.map((n) => [n.x, n.y, n.parent, n.r]), branches: branches.map((b) => b.path) };
})));
