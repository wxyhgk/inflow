// 标准答案：直接跑网页的 bonds.js。
const { SHARED, nameOf, stateOf, inviter, nextInvitation, coupleWith, shown, recolour, byPerson, mark } = await import(new URL("../../../frontend/src/bonds/bonds.js", import.meta.url));

const person = (id, display_name, avatar_hue) => ({ id, display_name, avatar_hue });
const me = person(1, "林晚", 188);
const [zhou, mu, he] = [person(13, "阿舟", 200), person(14, "小木", 285), person(15, "小禾", 10)];
const at = (user, state) => ({ user, state });
const thing = (id, by, hidden = false, status = "done") => ({ id, title: `事${id}`, status, completed_on: status === "done" ? "2026-05-01" : null, by, hidden, scene: { icon: "sea" } });
const bond = (id, kind, state, people, items = [], name = "") => ({ id, kind, name, state, put_away: false, people, items });

const bonds = [
  bond(1, "couple", "memory", [at(zhou, "apart")], [thing(1, 1), thing(2, 13)]),
  bond(2, "couple", "waiting", [at(zhou, "invited")]),
  bond(3, "family", "together", [at(zhou, "together"), at(mu, "together"), at(he, "invited")], [thing(5, 14), thing(3, 1, true), thing(4, 13, false, "open"), thing(6, 1)], "海边的家"),
  bond(4, "family", "invited", [at(mu, "together"), at(zhou, "invited")]),
  bond(5, "couple", "invited", [at(he, "together")]),
  bond(6, "couple", "together", [at(mu, "together")], [thing(7, 1)]),
  bond(7, "couple", "memory", []),
];
const crowd = [200, 210, 190, 285, 300, 10, null, 5].map((hue, i) => person(i + 1, `人${i}`, hue));

console.log(JSON.stringify({
  me, bonds, crowd,
  shared: SHARED,
  names: bonds.map(nameOf),
  states: bonds.map(stateOf),
  inviters: bonds.map((b) => inviter(b)?.id ?? 0),
  shown: bonds.map((b) => shown(b).map((i) => i.id)),
  groups: bonds.map((b) => byPerson(b, me).map((g) => [g.user.id, ...g.items.map((i) => i.id)])),
  hues: recolour(crowd).map((u) => u.avatar_hue),
  couples: [13, 14, 15, 99].map((id) => coupleWith(bonds, id)?.id ?? 0),
  first: nextInvitation(bonds, me, [], "/")?.id ?? 0,
  second: nextInvitation(bonds, me, [mark(me, bonds[3])], "/")?.id ?? 0,
}));
