import { get, post } from "../lib/api.js";

// 每个平台各有一张码。guest：给现场没加入的人扫，只有这台电脑的主人能用
export const api = {
  platforms: async () => (await get("/bots")).platforms,
  scan: (platform, guest) => post("/bots/scan", { platform, guest }), // → {platform, state, url, note}
  look: (platform, guest) => get(`/bots/scan?platform=${platform}&guest=${guest}`),
  digits: (platform, guest, digits) => post("/bots/scan/digits", { platform, guest, digits }),
};
