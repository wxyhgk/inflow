// 可以直接点的预设短句，代替麦克风。全部是虚构的例子。

const GENERAL = {
  clock: ["看看今年的遗憾", "记下：去海边捡一次贝壳", "谁和我一样"],
  items: ["看看今年的遗憾", "记下：去海边捡一次贝壳", "完成了游泳学会换气"],
  explore: ["开始探索", "谁和我一样"],
  match: ["谁和我一样", "和另一个我聊聊", "回到首页"],
  twin: ["今天有点累，想有人陪着坐一会儿", "我一直惦记着和爸爸看日出的事", "回到首页"],
};

// 与探索的三个问题一一对应。
const ANSWERS = [
  ["爸爸在旁边，我们都没说话，但很安心", "一个人到了那里，没有人催我，很自由"],
  ["总说下次一起去，每次想起来都有点想他", "一直没敢迈出那一步，怕做不好"],
  ["能和他安静待在一起的时间", "按自己的节奏走一次"],
];

/** 探索页正在提问时 screen.count > 0，此时给对应那一问的示例回答。 */
export function presetsFor({ page, screen }) {
  if (page === "explore" && screen.count > 0) {
    return { label: "示例回答（虚构）", phrases: ANSWERS[screen.index] ?? [] };
  }
  return { label: "可以这样说", phrases: GENERAL[page] ?? [] };
}
