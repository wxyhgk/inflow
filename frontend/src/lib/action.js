import { useState } from "react";
import { useApp } from "./app.jsx";

// 执行一次操作：忙碌状态、错误、成功后刷新。busy 是正在做的那件的名字。
export function useAction() {
  const { bump } = useApp();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  async function run(name, action, onDone) {
    setBusy(name);
    setError(null);
    try {
      const result = await action();
      onDone?.(result);
      bump();
    } catch (e) {
      setError(e);
      // 状态可能已在别处变了（例如另一个窗口），重新读取当前情况。
      if (e.status === 409) bump();
    }
    setBusy(null);
  }
  return { busy, error, run };
}
