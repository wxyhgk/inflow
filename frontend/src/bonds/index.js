import Bonds from "./Bonds.jsx";
import { SEEN } from "./bonds.js";
import Invited from "./Invited.jsx";
import { AwayLink, List } from "./List.jsx";
import { Gather, Together } from "./Start.jsx";

export default {
  id: "bonds",
  routes: { bonds: { view: Bonds, title: "在一起", param: "bondId", ownInput: true } },
  parts: {
    "page.toast": Invited,
    "people.nearby": Gather,
    "connections.top": List,
    "connections.one": Together,
    "connections.end": AwayLink,
  },
  privacy: [
    [
      "在一起、一家人、朋友都要本人答应",
      "答应以后默认能看到彼此清单的标题、进度和画面，看不到备注、遗憾程度和探索过程，每件事都能单独藏起来。分开以后留成回忆，自己的部分随时能藏。",
    ],
  ],
  keeps: [SEEN],
};
