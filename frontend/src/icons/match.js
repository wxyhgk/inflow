import catalog from "../../../shared/scenes.json" with { type: "json" };

// 松手那一刻用的本地判断，不等网络；存下之后以后端给的 scene.icon 为准。
// 从一句话里认出该挂哪盏灯：命中的词越长越准；都没命中就先是一棵新芽。
export function iconFor(text) {
  let best = { key: "sprout", length: 0 };
  for (const { key, words } of catalog) {
    for (const word of words) {
      if (word.length > best.length && text.includes(word)) best = { key, length: word.length };
    }
  }
  return best.key;
}

export const iconLabel = (key) => catalog.find((icon) => icon.key === key).label;
