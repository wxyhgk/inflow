import BotsLink from "./BotsLink.jsx";
import BotsView from "./BotsView.jsx";

export default {
  id: "bots",
  routes: { bots: { view: BotsView, title: "微信和 QQ", nav: "", full: true } },
  parts: { "home.hint": BotsLink },
  links: [{ title: "用微信或 QQ 记", text: "扫码以后，直接在聊天里说。", href: "#/bots", label: "去扫码" }],
  privacy: [
    ["微信和 QQ", "在那里说的话会经过腾讯的服务器，再到这台电脑，并发给境外的 Anthropic，由 Claude 听懂后回你。转发来的聊天记录只在这台电脑上看一遍，不保存。挑出来的事，你点头才记。"],
  ],
};
