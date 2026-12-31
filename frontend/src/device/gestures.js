// 圆屏手势识别。不依赖 React 或 DOM，计时器可注入，便于测试。

const DOUBLE_TAP_MS = 260;
const LONG_PRESS_MS = 550;
const SWIPE_PX = 36;
const STILL_PX = 10;

/**
 * 喂入 down/move/up/cancel，识别出 tap、double_tap、swipe_left、swipe_right、long_press。
 * 单击要等 DOUBLE_TAP_MS 才发出，确认后面没有第二下。
 */
export function createGestures({ onGesture, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (id) => clearTimeout(id) }) {
  let press = null; // {x, y, moved}
  let pressTimer = null;
  let tapTimer = null;
  let tapWaiting = false;

  function stopPress() {
    clearTimer(pressTimer);
    press = null;
  }

  // 第二下变成了滑动、长按或被打断时，第一下仍是一次完整的单击。
  function flushTap() {
    clearTimer(tapTimer);
    if (!tapWaiting) return;
    tapWaiting = false;
    onGesture("tap");
  }

  return {
    down(x, y) {
      stopPress();
      clearTimer(tapTimer);
      press = { x, y, moved: false };
      pressTimer = setTimer(() => {
        stopPress();
        flushTap();
        onGesture("long_press");
      }, LONG_PRESS_MS);
    },
    move(x, y) {
      if (!press || press.moved) return;
      if (Math.hypot(x - press.x, y - press.y) > STILL_PX) {
        press.moved = true;
        clearTimer(pressTimer);
      }
    },
    up(x, y) {
      if (!press) return;
      this.move(x, y);
      const { moved } = press;
      const dx = x - press.x;
      const dy = y - press.y;
      stopPress();
      if (moved) {
        flushTap();
        if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) {
          onGesture(dx < 0 ? "swipe_left" : "swipe_right");
        }
      } else if (tapWaiting) {
        tapWaiting = false;
        onGesture("double_tap");
      } else {
        tapWaiting = true;
        tapTimer = setTimer(flushTap, DOUBLE_TAP_MS);
      }
    },
    cancel() {
      if (!press) return;
      stopPress();
      flushTap();
    },
    dispose() {
      stopPress();
      clearTimer(tapTimer);
      tapWaiting = false;
    },
  };
}

/** 圆屏获得焦点时的按键。向左滑是下一页，所以右方向键对应 swipe_left。 */
export function keyToAction({ key, shiftKey, repeat, ctrlKey, metaKey, altKey }) {
  if (repeat || ctrlKey || metaKey || altKey) return null;
  if (key === "Enter") return shiftKey ? "double_tap" : "tap";
  return { ArrowRight: "swipe_left", ArrowLeft: "swipe_right", ArrowUp: "raise", ArrowDown: "lower", " ": "talk", m: "mute", M: "mute" }[key] ?? null;
}
