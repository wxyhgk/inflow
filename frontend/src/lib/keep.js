// 记在这台设备上的一点小事。浏览器不让存时，当作没有记过。
export function recall(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

export function keep(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 只在这次打开期间有效。
  }
}

export function forget(...keys) {
  try {
    keys.forEach((key) => localStorage.removeItem(key));
  } catch {
    // 本来就没有存下。
  }
}
