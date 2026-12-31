// 按着的手指滑出圆球这么远（圆球宽度的倍数，从圆心算），松开就不记。
const FAR = 1.1;

export const slidOff = ({ left, top, width, height }, x, y) => Math.hypot(x - left - width / 2, y - top - height / 2) > width * FAR;

// 安卓按住不放会去选旁边的字、弹出「复制」。手指碰下的那一刻就拦住，后面的长按手势不会开始。
// React 的 touchstart 拦不住（passive），只能自己挂。返回停止监听的函数
export function holdStill(element) {
  const stop = (event) => event.cancelable && event.preventDefault();
  element.addEventListener("touchstart", stop, { passive: false });
  return () => element.removeEventListener("touchstart", stop);
}

// 手指按久了，手机会弹出自己的菜单（复制、在新标签打开）。鼠标右键和输入框照常。
export const blockTouchMenu = (event) => {
  const { pointerType } = event.nativeEvent ?? event;
  if (pointerType === "touch" && !event.target.closest("input, textarea")) event.preventDefault();
};
