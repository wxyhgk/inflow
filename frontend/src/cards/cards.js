export const MOST = 80;

// 微信号、电话、邮箱、QQ 号这样的一串，单独拿出来，点一下就能复制
const WORTH = /\+?\d(?:[ -]?\d){4,}(?![\w@.])|[A-Za-z0-9][\w.@+-]{4,}[\w]/g;

// 一句话拆成 [{text, copy}]，copy 是能复制的那几段
export function pieces(text) {
  const found = [];
  let last = 0;
  for (const { 0: hit, index } of text.matchAll(WORTH)) {
    if (index > last) found.push({ text: text.slice(last, index), copy: false });
    found.push({ text: hit, copy: true });
    last = index + hit.length;
  }
  if (last < text.length) found.push({ text: text.slice(last), copy: false });
  return found;
}

export const withPerson = (people, id) => people?.find((p) => p.user.id === id);
export const inState = (people, state) => people?.filter((p) => p.state === state) ?? [];

// 刚换到、还没看过的那一张；想和我换、还没弹过的那一位
export const nextFresh = (people, played) => inState(people, "swapped").find((p) => !p.told && !played.has(mark(p)));
export const nextAsk = (people, played) => inState(people, "asking").find((p) => !p.told && !played.has(mark(p)));
export const mark = ({ user, state, at }) => `${user.id}/${state}/${at}`;

// 两张摆在一起时，颜色太像就给我的那张换一个。hue 是避开紫色以后的色相
const gap = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
export const apart = (mine, theirs, hue) =>
  [0, 150, 200, 100].map((turn) => (mine + turn) % 360).find((next) => gap(hue(next), hue(theirs)) >= 50) ?? mine;

// 接口刚回来的那一条，换掉原来的
export const merged = (people, entry) => [entry, ...people.filter((p) => p.user.id !== entry.user.id)];
