// 网页演示版没有服务器：要用到真人、AI、聊天软件和模拟设备服务的几项先拿掉，剩下的都真的能点。
import { FEATURES } from "../src/features.js";

const WITHOUT = ["talk", "live", "people", "bonds", "cards", "surprises", "device", "say", "door", "ties", "bots", "mylink"];
for (const id of WITHOUT) {
  const place = FEATURES.findIndex((one) => one.id === id);
  if (place >= 0) FEATURES.splice(place, 1);
}
