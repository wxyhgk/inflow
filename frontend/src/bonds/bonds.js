import { iconFor } from "../icons/match.js";

// 提醒过的邀请，记在这台设备上。每个人各记各的：同一台电脑可以换人用。
export const SEEN = "lifelist-bonds";
export const mark = (me, bond) => `${me.id}/${bond.id}`;

// 答应之前要写清楚的事。邀请的人和收到的人看到的是同一句。
export const SHARED = "你们默认能看到彼此清单里每件事的标题、进度和画面，看不到备注。不想给看的，随时可以逐件藏起来。";

// 三种关系：按钮上的字、图标，和邀请时的说法
export const KINDS = [
  { id: "couple", name: "情侣", icon: "love", asks: "想和你在一起" },
  { id: "family", name: "家人", icon: "family", asks: "邀请你成为一家人" },
  { id: "friends", name: "朋友", icon: "friend", asks: "想和你做朋友" },
];
export const kindOf = (id) => KINDS.find((k) => k.id === id) ?? KINDS[2];

const names = (people) => people.map(({ user }) => user.display_name).join("、");

export function nameOf({ kind, name, people }) {
  if (kind === "family") return name || "一家人";
  if (kind === "friends" && (name || !people.length)) return name || "朋友";
  return people.length ? `我和 ${names(people)}` : "两个人";
}

export function stateOf({ kind, state, people }) {
  if (state === "invited") return "等你回答";
  if (state === "waiting") return `等 ${names(people.filter((p) => p.state === "invited"))} 回答`;
  if (state === "memory") return "回忆";
  if (kind === "friends") return "朋友";
  return kind === "couple" ? "在一起" : `${here(people).length + 1} 个人`;
}

export const here = (people) => people.filter((p) => p.state === "together");
export const asked = (people) => people.filter((p) => p.state === "invited");

// 谁来邀请的：已经在里面、最早的那一位
export const inviter = ({ people }) => here(people)[0]?.user;

export const nextInvitation = (bonds, me, seen, path) =>
  bonds.find((b) => b.state === "invited" && inviter(b) && path !== `/bonds/${b.id}` && !seen.includes(mark(me, b)));

// 和这个人现在有的某种关系，不算回忆
export const bondWith = (bonds, person, kind) =>
  bonds.find((b) => b.kind === kind && b.state !== "memory" && b.people.some((p) => p.user.id === person));
export const coupleWith = (bonds, person) => bondWith(bonds, person, "couple");

// 放进共同画面的事：大家都看得到的那些。藏起来的只有自己知道，不画。
export const shown = ({ items }) =>
  items
    .filter((i) => !i.hidden)
    .map((i) => ({ ...i, key: i.scene?.icon ?? iconFor(i.title), done: i.status === "done" }));

// 头像的颜色是随机来的，放在一起可能很像。在共同的画面里，撞上的那位换一个颜色。
const HUES = [20, 200, 140, 50, 340, 170, 230, 90, 0, 115, 70, 215];
const gap = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
const tones = (hue) => (hue >= 240 && hue < 330 ? hue - 220 : hue); // 和头像一样，避开留给「模拟」的紫色

export function recolour(users) {
  const taken = [];
  return users.map((user) => {
    const far = (hue) => Math.min(...taken.map((t) => gap(tones(hue), t)), 360);
    const own = user.avatar_hue ?? 0;
    const hue = far(own) >= 45 ? own : HUES.reduce((best, h) => (far(h) > far(best) ? h : best), own);
    taken.push(tones(hue));
    return { ...user, avatar_hue: hue };
  });
}

export const everyone = ({ people }, me) => recolour([me, ...people.map((p) => p.user)]);

// 每个人一组，自己在最前
export const byPerson = (bond, me) =>
  everyone(bond, me)
    .map((user) => ({ user, mine: user.id === me.id, items: bond.items.filter((i) => i.by === user.id) }))
    .filter((group) => group.items.length);
