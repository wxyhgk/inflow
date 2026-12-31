import Match from "./MatchView.jsx";

export default {
  id: "match",
  routes: { match: { view: Match, title: "匹配", param: "explorationId" } },
  privacy: [
    ["匹配要你先开启", "没有开启时，你不会出现在别人的匹配里，你也看不到别人。"],
    ["开启后别人看得到", "你的名片（名字、城市、简介）、想做的事、你确认的需求，以及你写给对方的一句话。"],
  ],
};
