import { STYLE } from "../town/style.js";

// 一件事落在哪里：先分水、陆、空，陆上再分小镇、城市、树林、山。不让人选，按类别自动定。
// keys 与 shared/scenes.json 一致（测试会核对）。at 是从正面看过去的 [经度, 纬度]；大海和天空各守着 wide 弧度的一圈。
export const REALMS = [
  { id: "land", name: "陆地", color: 0x5fd068 },
  { id: "water", name: "大海", color: 0x35b6ff },
  { id: "air", name: "天空", color: 0xffb3d1 },
];

const { lands } = STYLE;
export const PLACES = [
  { id: "town", realm: "land", at: [-0.12, -0.52], grass: 0xffc0cf, line: 0xff7fa0, keys: ["family", "friend", "love", "pet", "home", "birthday", "cook"] },
  { id: "city", realm: "land", at: [-0.95, -0.05], grass: 0xd3cbf5, line: 0x8d7bf0, keys: ["city", "work", "study", "train", "run", "cycle", "health", "trip"] },
  { id: "grove", realm: "land", at: [-0.72, -0.8], grass: 0xa6e573, line: 0xffa62b, keys: ["read", "write", "music", "paint", "photo", "plant", "sprout"] },
  { id: "peak", realm: "land", at: [-0.5, 0.52], grass: 0x9fe3b4, line: 0x3ccb7f, keys: ["hike", "ski", "camp"] },
  { id: "sea", realm: "water", at: [0.78, -0.24], wide: 0.7, grass: lands.shore.grass, line: 0xffffff, keys: ["sea", "swim"] },
  { id: "sky", realm: "air", at: [0.4, 0.72], wide: 0.56, line: 0xffe27a, keys: ["skydive", "stars"] },
];

// 类别表认不出、或只知道是旅行时，再看一眼原话
const WORDS = [
  ["sea", ["坐船", "帆船", "划船", "皮划艇", "桨板", "冲浪", "钓鱼", "出海", "浮潜", "看鲸", "邮轮", "轮渡", "海岛", "海钓", "赶潮"]],
  ["sky", ["飞机", "飞行", "风筝", "滑翔", "热气球", "直升机", "日出", "月亮", "月食", "日食", "极光", "彩虹", "无人机", "云海"]],
];
const VAGUE = ["sprout", "trip"];
const byKey = new Map(PLACES.flatMap(({ keys }, i) => keys.map((key) => [key, i])));
const indexOf = (id) => PLACES.findIndex((one) => one.id === id);

// 第几处。不知道是哪一类的（别人的事只给件数），轮着放
export function placeOf(item, index = 0) {
  const key = item?.key;
  if (VAGUE.includes(key)) {
    const said = WORDS.find(([, words]) => words.some((word) => item.title?.includes(word)));
    if (said) return indexOf(said[0]);
  }
  return byKey.get(key) ?? index % PLACES.length;
}
export const realmAt = (place) => PLACES[place].realm;
export const realmOf = (item, index) => realmAt(placeOf(item, index));
