import CardsView from "./CardsView.jsx";
import Host from "./Host.jsx";
import { AtHome, Folder, StillAsking, Swap, WithOther } from "./Swap.jsx";

export default {
  id: "cards",
  routes: { cards: { view: CardsView, title: "名片", ownInput: true } },
  parts: {
    "page.toast": Host,
    "people.one": Swap,
    "connections.head": WithOther,
    "connections.top": Folder,
    "bonds.one": AtHome,
    "home.words": StillAsking,
  },
  links: [{ title: "名片", text: "写一句自己的，微信号、电话都行，和现场的人交换。", href: "#/cards", label: "我的名片" }],
  privacy: [["名片要两边都点了才看得到", "换过的人才看得到你写的那一句，随时能改、能收回。存在这台电脑上，离开时一起删掉，不发给任何 AI。"]],
};
