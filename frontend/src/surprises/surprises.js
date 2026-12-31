// 提醒过的惊喜，记在这台设备上，每个人各记各的
export const SEEN = "lifelist-surprises";
export const mark = (me, bond, surprise) => `${me.id}/${bond.id}/${surprise.id}`;

// 上一份至少有一位别人拆开了，才能准备下一份；后端也是这么算的
export const canWrap = (surprises, bond) =>
  surprises.every((s) => bond.people.some((p) => s.opened_by.includes(p.user.id)));

// 它是用哪两件事做的。后来藏起来的事会少掉
export function madeOf({ made_of }, me, bond) {
  if (!made_of.length) return "做它的那些事，现在不给看了。";
  const whose = (by) => {
    const other = bond.people.find((p) => p.user.id === by)?.user.display_name;
    return by === me.id ? "我的" : other ? ` ${other} 的` : "";
  };
  return `它是用${made_of.map(({ title, by }) => `${whose(by)}「${title}」`).join("和")}做的。`;
}

// 除了我，还有谁拆开了
export const openedBy = (surprise, bond) =>
  bond.people.filter((p) => surprise.opened_by.includes(p.user.id)).map((p) => p.user.display_name);

// 别人准备好、我还没拆、也没提醒过的
export const fresh = (surprises, me, bond, seen) =>
  surprises.find((s) => s.made_by.id !== me.id && !s.inside && !seen.includes(mark(me, bond, s)));
