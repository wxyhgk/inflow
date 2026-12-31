import Arrive from "./Arrive.jsx";
import { idIn } from "./mylink.js";
import MyLinkView from "./MyLinkView.jsx";

export default {
  id: "mylink",
  routes: { mylink: { view: MyLinkView, title: "我的链接", nav: "", full: true } },
  arrive: { test: (place) => idIn(place) !== null, view: Arrive },
  links: [{ title: "在另一块屏上打开", text: "手机、平板都用同一个链接，都是你。", href: "#/mylink", label: "我的链接" }],
  privacy: [["我的链接", "拿到它的人就能进你的岛，像你一样看和改。只发给自己。"]],
};
