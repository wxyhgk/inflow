// grass 是小星球上那块大陆的草色。
// 每类事归在哪一面。同一面的事有路相连；小星球上，一面就是一块大陆。key 与 shared/scenes.json 一致（check.mjs 会核对）。
export const SIDES = [
  { name: "身边的人", color: 0xff7fa0, grass: [1, 0.66, 0.74], keys: ["family", "friend", "love", "pet", "home", "birthday"] },
  { name: "远方", color: 0x4bb4ff, grass: [0.5, 0.86, 0.8], keys: ["trip", "city", "sea", "stars", "camp", "hike"] },
  { name: "学与做", color: 0xffc928, grass: [1, 0.78, 0.3], keys: ["read", "write", "music", "paint", "study", "work"] },
  { name: "运动", color: 0xff8a3d, grass: [1, 0.6, 0.4], keys: ["run", "swim", "cycle", "ski", "skydive", "health"] },
  { name: "日常", color: 0x3ccb7f, grass: [0.58, 0.86, 0.45], keys: ["cook", "plant", "photo", "train", "sprout"] },
];
const side = new Map(SIDES.flatMap(({ keys }, i) => keys.map((key) => [key, i])));
export const sideOf = (item, index = 0) => side.get(item?.key) ?? index % SIDES.length;
