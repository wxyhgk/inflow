// 自动感应的插口。现在是空的，靠手动排；写好一种感应就加进 SENSORS，别处不用改。
//
// 一种感应：{ id, ready(), start(link) → { hear?(from, data), stop() } }
//   ready()  这台设备现在能不能用。
//   link.me          这块屏的 id
//   link.devices()   现在有哪些屏，从左到右
//   link.time()      各屏对好的时间，毫秒
//   link.say(data)   给其他屏传一句暗号（字符串），对方从 hear 收到
//   link.found({ to, dx, dy })  发现了：to 那块屏的中心在我右边 dx 毫米（左边为负），下沿高 dy 毫米（不知道就不写）
//
// 只在「调整」时运行。手动挪过的屏以手动为准，直到又被感应到。
export const SENSORS = [];

// 一种感应坏了不影响别的，也不影响手动。
export function startSensors(link, sensors = SENSORS) {
  const running = [];
  const safely = (id, work) => {
    try {
      return work();
    } catch (error) {
      console.warn(`感应 ${id} 出错`, error);
      return undefined;
    }
  };
  for (const { id, ready, start } of sensors) {
    const one = safely(id, () => ready() && start(link));
    if (one) running.push([id, one]);
  }
  return {
    hear: (from, data) => running.forEach(([id, one]) => safely(id, () => one.hear?.(from, data))),
    stop: () => running.forEach(([id, one]) => safely(id, () => one.stop())),
  };
}
