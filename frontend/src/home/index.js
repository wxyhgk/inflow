import Home from "./HomeView.jsx";

// 名字跟着选中的形式走，所以没有 title
export default { id: "home", routes: { tree: { view: Home, ownInput: true } } };
