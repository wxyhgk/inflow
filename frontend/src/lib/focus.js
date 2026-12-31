import { useEffect, useRef } from "react";

// 换页后把焦点交给新页面的标题。标题可能等数据回来才出现，所以先记下「待聚焦」。
let pending = false;
let origin = null;

export function requestTitleFocus() {
  pending = true;
  origin = document.activeElement;
}

export function holdFocus(main) {
  if (pending) main.focus({ preventScroll: true });
}

export function claimTitleFocus(heading) {
  if (!pending) return;
  pending = false;
  // 等待期间使用者可能已经在别处操作，不抢焦点。
  const active = document.activeElement;
  if (!active || active === origin || active.contains(heading)) {
    heading.focus({ preventScroll: true });
  }
}

// 操作后原来的按钮或输入框会消失，键盘焦点随之丢失；这时把焦点放到 ref 指向的位置。
export function useRefocus(key) {
  const ref = useRef(null);
  const before = useRef(key);
  useEffect(() => {
    if (before.current === key) return;
    before.current = key;
    if (document.activeElement === document.body) ref.current?.focus({ preventScroll: true });
  }, [key]);
  return ref;
}
