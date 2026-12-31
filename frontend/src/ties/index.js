import TiesView from "./TiesView.jsx";

export default {
  id: "ties",
  routes: { ties: { view: TiesView, title: "谁和谁", nav: "", ownInput: true } },
  links: [{ title: "谁和谁", text: "定谁是情侣、家人、朋友，拼屏时画面跟着变。只有这台电脑能打开。", href: "#/ties", label: "去定" }],
};
