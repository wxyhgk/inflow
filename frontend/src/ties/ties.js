// most 是最多几个人
export const KINDS = [
  { kind: "couple", name: "情侣", most: 2 },
  { kind: "family", name: "家人", most: 12 },
  { kind: "friends", name: "朋友", most: 12 },
];

export const nameOf = (kind) => KINDS.find((one) => one.kind === kind)?.name ?? "";

// 名字里有这几个字就算，不分大小写和空格；选中的人一直留着，免得换个词就看不见了
export function search(people, words, picked = []) {
  const plain = (text) => text.toLowerCase().replace(/\s/g, "");
  const wanted = plain(words);
  return people.filter((one) => picked.includes(one.id) || plain(one.display_name).includes(wanted));
}

export const fits = (kind, count) => count >= 2 && count <= KINDS.find((one) => one.kind === kind).most;
