import Begin from "./Begin.jsx";
import Explore from "./ExploreView.jsx";

export default {
  id: "explore",
  routes: { explore: { view: Explore, title: "探索", param: "explorationId", required: true } },
  parts: { "memory.open": Begin },
  privacy: [["这些始终只有你能看", "遗憾程度、三个问题的回答，以及你写给自己的那句话。"]],
};
