/** 与前一步成败无关的事件：它们成功了，也不代表先前失败的那个已经解决。 */
export const isIndependent = (kind) => kind === "sync" || kind === "lower";

/**
 * 逐个发送设备事件：上一个有了结果才发下一个，结果顺序与操作顺序一致。
 * 某个事件失败时，排在后面的一并丢弃——它们是在「前一步已生效」的前提下点的——只留下失败的那个可重试。
 * 例外是 "lower"：无论前面出什么错，遮住屏幕都要送到。
 * kind 为 "sync" 的事件是重新读取状态，也走同一队列，避免旧状态盖住新状态。
 */
export function createEventQueue({ send, onResult, onError }) {
  let waiting = [];
  let failed = null;
  let running = false;

  async function drain() {
    if (running) return;
    running = true;
    while (waiting.length) {
      const event = waiting.shift();
      try {
        onResult(await send(event), event);
      } catch (error) {
        waiting = waiting.filter(({ kind }) => kind === "lower");
        failed = event;
        onError(error, event);
      }
    }
    running = false;
  }

  function push(event) {
    if (event.kind === "sync" && waiting.at(-1)?.kind === "sync") return;
    if (!isIndependent(event.kind)) failed = null;
    waiting.push(event);
    drain();
  }

  return {
    push,
    retry() {
      const event = failed;
      failed = null;
      if (event) push(event);
    },
  };
}
