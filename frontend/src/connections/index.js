import Connections from "./Connections.jsx";

export default {
  id: "connections",
  routes: { connections: { view: Connections, title: "连接", param: "connectionId" } },
  links: [{ title: "往来", text: "写过的信、在一起的人和收起来的回忆。", href: "#/connections", label: "打开" }],
  privacy: [["连接要双方同意", "普通连接和深度链接都一样，任何一方随时可以退出。"]],
};
