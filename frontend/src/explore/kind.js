import { iconFor } from "../icons/match.js";

// 图标认出来的事，多半就是这一类。只用来先替人选上，本人点了才算。
export const KIND = {
  hike: "sunrise_hike",
  write: "write_story",
  trip: "solo_trip",
  music: "learn_instrument",
  skydive: "first_skydive",
  cook: "family_cooking",
  swim: "learn_swim",
  friend: "old_friend",
};

export const kindOf = (title) => KIND[iconFor(title)] ?? "";
