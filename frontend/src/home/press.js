// 按着的手指滑出圆球这么远（圆球宽度的倍数，从圆心算），松开就不记。
const FAR = 1.1;

export const slidOff = ({ left, top, width, height }, x, y) => Math.hypot(x - left - width / 2, y - top - height / 2) > width * FAR;

// 手指按久了，手机会弹出自己的菜单（复制、在新标签打开）。鼠标右键和输入框照常。
export const blockTouchMenu = (event) => {
  const { pointerType } = event.nativeEvent ?? event;
  if (pointerType === "touch" && !event.target.closest("input, textarea")) event.preventDefault();
};
