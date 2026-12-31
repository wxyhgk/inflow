import { frame } from "./frame.mjs";

const cache = new Map();

// 一枚图标的地址，可以直接放进 <img>。esbuild 会把 art/ 里的每个文件都打进来。
export function iconSource(key, theme) {
  const art = frame(require(`./art/${key}.svg`), key, theme.icons(key));
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(art.replace("<svg ", '<svg width="384" height="384" '))}`;
}

// 解码好的位图，给画布用。
export function iconImage(key, theme) {
  const slot = `${theme.id}/${key}`;
  if (!cache.has(slot)) {
    const image = new Image(384, 384);
    image.src = iconSource(key, theme);
    cache.set(slot, image.decode().then(() => image));
  }
  return cache.get(slot);
}
