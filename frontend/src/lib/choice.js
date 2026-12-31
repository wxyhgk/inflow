import { useSyncExternalStore } from "react";

// 几选一的外观设置（主题、形式），记在这台电脑上。options 的第一项是默认；记住的值已经不存在时也回到默认。
export function choice(key, options) {
  const pick = (id) => options.find((option) => option.id === id) ?? options[0];
  const watchers = new Set();
  let current = pick(read(key));
  let picked = read(key) !== null; // 是不是自己选过

  function set(id) {
    current = pick(id);
    picked = true;
    try {
      localStorage.setItem(key, current.id);
    } catch {
      // 浏览器不让存时，只在这次打开期间有效。
    }
    watchers.forEach((callback) => callback());
  }

  function subscribe(callback) {
    watchers.add(callback);
    return () => watchers.delete(callback);
  }

  return { get: () => current, set, watch: subscribe, picked: () => picked, use: () => useSyncExternalStore(subscribe, () => current) };
}

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
