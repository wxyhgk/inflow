import Talk from "./Talk.jsx";
import TalkLink from "./TalkLink.jsx";

export default {
  id: "talk",
  routes: { talk: { view: Talk, title: "说说话", nav: "tree", ownInput: true } },
  parts: { "home.hint": TalkLink },
  privacy: [["说说话不留下", "你在「说说话」里说的话、录的音，都只在这台电脑上处理，不保存。"]],
};
