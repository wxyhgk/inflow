// 复制一段字。局域网的 http 页面里没有 navigator.clipboard，有时也不让用：换老办法。
export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 往下走
  }
  const back = document.activeElement;
  const box = document.createElement("textarea");
  box.value = text;
  box.readOnly = true; // 手机上不弹键盘
  box.style.position = "fixed";
  // 开着的对话框会把焦点抢回去，放在它里面才选得中
  (back?.closest('[role="dialog"]') ?? document.body).append(box);
  box.select();
  box.setSelectionRange(0, text.length);
  const done = document.execCommand("copy");
  box.remove();
  back?.focus({ preventScroll: true });
  return done;
}
