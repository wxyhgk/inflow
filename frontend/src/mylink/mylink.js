// 地址里的 ?id=小满-7k3q9f2m；没有就是 null
export const idIn = ({ search }) => new URLSearchParams(search).get("id");

// 去掉 id，# 后面要去的地方留着
export function without({ pathname, search, hash }) {
  const rest = new URLSearchParams(search);
  rest.delete("id");
  return `${pathname}${rest.size ? `?${rest}` : ""}${hash}`;
}

// 局域网的 http 页面里没有 navigator.clipboard，有时也不让用：换老办法。
export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    // 往下走
  }
  const box = document.createElement("textarea");
  box.value = text;
  box.readOnly = true; // 手机上不弹键盘
  box.style.position = "fixed";
  document.body.append(box);
  box.select();
  box.setSelectionRange(0, text.length);
  const done = document.execCommand("copy");
  box.remove();
  if (!done) throw new Error("没有复制上，用另一台设备扫这张码。");
}
