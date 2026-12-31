import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// 通用检查从目录里找出所有主题和形式，新加的会自动算进来。
export const SRC = join(import.meta.dirname, "../src");
export const read = (path) => readFileSync(join(SRC, path), "utf8");

const folders = (path) =>
  readdirSync(join(SRC, path), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

export const files = (path, ending) =>
  readdirSync(join(SRC, path), { recursive: true })
    .filter((name) => name.endsWith(ending))
    .map((name) => join(path, name));

const load = async (path) => (await import(join(SRC, path))).default;

export const themes = await Promise.all(
  folders("themes").map(async (id) => ({
    id,
    css: read(`themes/${id}/tokens.css`),
    index: read(`themes/${id}/index.js`),
    motion: await load(`themes/${id}/motion.js`),
    icons: await load(`themes/${id}/icons.js`),
    tree: await load(`themes/${id}/tree.js`),
  })),
);

// forms/town/ 没有 index.js：它是岛和星球共用的部分，不是一种形式
export const forms = await Promise.all(folders("forms").filter((id) => existsSync(join(SRC, "forms", id, "index.js"))).map((id) => load(`forms/${id}/index.js`)));
