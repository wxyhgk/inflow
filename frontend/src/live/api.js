import { api as shared, get, post } from "../lib/api.js";

export const api = {
  ...shared,
  ready: async () => (await get("/live")).ready,
  // 用浏览器的 SDP 建立通话：{sdp OpenAI 的回答, seconds 最长多久, support 求助信息}
  open: (sdp) => post("/live/call", { sdp }),
  // 从说过的话里挑出要记的事：{items: [{title, done}], support}
  pick: (talked) => post("/live/pick", talked),
  // 刚听到的话要不要停下来给求助信息：返回那段话或 null
  heard: async (text) => (await post("/live/heard", { text })).support,
};
