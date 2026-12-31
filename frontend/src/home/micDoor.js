import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { canRecord } from "../lib/record.js";

// 手机打开的是 http 页面，浏览器不给麦克风：去同一台电脑的加密入口就有了。不需要或没开时是 null。
export const micUrl = ({ hostname, hash }, port) => (port ? `https://${hostname}:${port}/${hash}` : null);

export function useMicDoor() {
  const [port, setPort] = useState(null);
  useEffect(() => {
    if (!canRecord() && !globalThis.isSecureContext) api.health().then(({ mic_port }) => setPort(mic_port ?? null), () => {});
  }, []);
  return micUrl(window.location, port);
}
