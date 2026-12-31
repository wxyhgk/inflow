import { KEPT } from "./shelf.js";
import HomeDoor from "./HomeDoor.jsx";
import Nearby from "./Nearby.jsx";
import ShowsView, { DEMOS } from "./ShowsView.jsx";
import WallView from "./WallView.jsx";

export default {
  id: "wall",
  // 占满整块屏，不要导航和设备
  routes: {
    wall: { view: WallView, title: "拼屏", nav: "", full: true, param: "code" },
    show: { view: WallView, title: "拼屏", nav: "", full: true, open: true, param: "demo", required: true, words: DEMOS.map(({ id }) => id) },
    shows: { view: ShowsView, title: "演示", nav: "", full: true, open: true },
  },
  parts: { "page.toast": Nearby, "home.beside": HomeDoor },
  keeps: [KEPT],
  links: [
    {
      title: "几块屏放在一起",
      text: "手机、平板和电脑并排放好，拼成一个画面：小火车串门、合成一颗心、一张圆桌，或者一幅长画面。",
      href: "#/wall",
      label: "去拼屏",
    },
  ],
};
