// npm test              全跑
// npm test -- forms ui  只跑这几块；tests/ 下的每个文件夹是一块
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../tests");
const modules = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
const asked = process.argv.slice(2);
const unknown = asked.filter((name) => !modules.includes(name));
if (unknown.length) {
  console.error(`没有这一块：${unknown.join("、")}。可选：${modules.join("、")}`);
  process.exit(2);
}

const files = (asked.length ? asked : modules).flatMap((name) => {
  const found = readdirSync(join(root, name)).filter((file) => file.endsWith(".test.mjs"));
  if (!found.length) throw new Error(`tests/${name} 里没有测试`);
  return found.map((file) => join(root, name, file));
});
process.exit(spawnSync(process.execPath, ["--test", ...files], { stdio: "inherit" }).status ?? 1);
