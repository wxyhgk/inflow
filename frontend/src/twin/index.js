import Link from "./Link.jsx";
import Twin from "./TwinView.jsx";

export default {
  id: "twin",
  parts: { "connections.letters": Link },
  routes: { twin: { view: Twin, title: "数字人", param: "ownerId", ownInput: true } },
  privacy: [["数字人要本人同意", "语气样例只用来提取说话习惯，不会保存原文。撤回同意后，语气特征立即清除。"]],
};
