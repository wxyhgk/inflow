import DoorView from "./DoorView.jsx";

export default {
  id: "door",
  routes: { door: { view: DoorView, title: "后台", nav: "", full: true } },
  links: [{ title: "扫码进来", text: "现场投在大屏上。只有这台电脑能打开。", href: "#/door", label: "打开后台" }],
};
