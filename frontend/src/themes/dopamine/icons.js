// 每枚图标一种底色，配两种别的颜色；主体一律是墨色，只留一处白光。
//        底         地面       浅色
const HUES = {
  orange: ["#FF8A3D", "#DB5A12", "#FFE9DA"],
  yellow: ["#FFC928", "#F09A00", "#FFF3C9"],
  green: ["#3CCB7F", "#0B6B3F", "#DDF6E7"],
  blue: ["#4BB4FF", "#0B5FA5", "#DDF0FF"],
  pink: ["#FF7FA0", "#B3234F", "#FFE4EB"],
};
const PAIRS = {
  orange: ["blue", "yellow"],
  yellow: ["pink", "orange"],
  green: ["yellow", "pink"],
  blue: ["orange", "yellow"],
  pink: ["yellow", "orange"],
};
const ICONS = {
  green: ["sprout", "cycle", "trip", "camp", "plant", "health"],
  blue: ["hike", "swim", "ski", "skydive", "sea", "stars", "paint", "work"],
  orange: ["family", "run", "home", "music", "cook"],
  yellow: ["read", "city", "pet", "write", "study", "train"],
  pink: ["friend", "love", "birthday", "photo"],
};

function look(hue) {
  const [ground, floor, tint] = HUES[hue];
  const [first, second] = PAIRS[hue].map((name) => HUES[name][0]);
  return {
    sky: [[0, ground]],
    glow: null,
    rim: null,
    swap: {
      "#0B141B": "#1B1D2A",
      "#14242D": floor,
      "#35505A": tint,
      "#D9783F": first,
      "#FFBF69": second,
      "#FFF3DC": "#FFFFFF",
    },
  };
}

const LOOKS = new Map(Object.entries(ICONS).flatMap(([hue, keys]) => keys.map((key) => [key, look(hue)])));

// 新加的图标没有分到颜色时，先用绿色。
export default (key) => LOOKS.get(key) ?? LOOKS.get("sprout");
