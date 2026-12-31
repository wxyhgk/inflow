// 哪些事放进画面、按什么顺序。items 是后端给的全部。
const id = (a, b) => a.id - b.id;

// 今年做到的，按做到的先后
export const doneThisYear = (items, year) =>
  items.filter((i) => i.completed_on?.startsWith(String(year))).sort((a, b) => a.completed_on.localeCompare(b.completed_on) || id(a, b));

// 所有的事，没做的也在。按记下的先后排：按日期排的话，补记一件旧事，后面的楼会全部挪位置
export const everything = (items) => [...items].sort(id);
