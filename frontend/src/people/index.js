import Hello from "./Hello.jsx";
import Join from "./Join.jsx";
import Nearby from "./Nearby.jsx";
import { SEEN } from "./people.js";

export default {
  id: "people",
  parts: { "page.join": Join, "page.toast": Hello, "home.words": Nearby },
  privacy: [["现场的人看得到", "同一个 Wi-Fi 里加入的人，能看到你的名字和今年做了几件事。看不到你写了什么。"]],
  keeps: [SEEN],
};
