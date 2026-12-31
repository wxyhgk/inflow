// 唯一的登记处。一个功能是 src/ 下的一个目录：删掉目录和它在这里的登记（引入和列出两处），其他功能照常。
// 排在前面的先显示；第一个登记的地址就是主页。
//
// 每个目录的 index.js 导出：
//   id        和目录同名
//   routes    {地址: {view, title, param 地址里的编号叫什么,
//             required 必须有编号, ownInput 自己有输入框, full 占满整块屏, open 不用加入也能看, words 只认这几个词}}；没有 title 时用当前形式的名字
//   parts     {位置名: 组件}，放进别人页面里的东西，见 lib/parts.jsx
//   arrive    {test, view}：test(location) 为真时，先显示 view，调用 onDone 以后才打开整个页面
//   promise、links、privacy   说明页上要写的话
//   keeps     记在浏览器里的名字，恢复演示数据时一起清掉
// 只有自己用的接口写在目录里的 api.js。功能之间不互相引用，共用的放到 lib/ 或 ui/。
import about from "./about/index.js";
import bonds from "./bonds/index.js";
import bots from "./bots/index.js";
import calm from "./calm/index.js";
import cards from "./cards/index.js";
import connections from "./connections/index.js";
import device from "./device/index.js";
import door from "./door/index.js";
import explore from "./explore/index.js";
import home from "./home/index.js";
import list from "./list/index.js";
import live from "./live/index.js";
import match from "./match/index.js";
import memory from "./memory/index.js";
import mylink from "./mylink/index.js";
import people from "./people/index.js";
import quotes from "./quotes/index.js";
import say from "./say/index.js";
import surprises from "./surprises/index.js";
import talk from "./talk/index.js";
import ties from "./ties/index.js";
import wall from "./wall/index.js";

export const FEATURES = [
  home,
  memory,
  quotes,
  people,
  calm,
  talk,
  live,
  list,
  match,
  explore,
  bonds,
  cards,
  surprises,
  connections,
  device,
  say,
  wall,
  door,
  ties,
  bots,
  mylink,
  about,
];
