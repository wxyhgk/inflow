import { useEffect, useState } from "react";
import { useApp, useLoad } from "../lib/app.jsx";
import { keep, recall } from "../lib/keep.js";
import { Island } from "../ui/index.js";
import { api } from "./api.js";
import { fresh, mark, SEEN } from "./surprises.js";

async function load() {
  const bonds = (await api.bonds()).filter((b) => b.state === "together");
  return Promise.all(bonds.map(async (bond) => ({ bond, surprises: await api.surprises(bond.id) })));
}

// 别人准备了一份惊喜时弹出来的一条，只弹一次。正在那个家里时不弹，盒子就在眼前。
export default function Arrived({ path, quiet }) {
  const { me, navigate } = useApp();
  const { data } = useLoad(load);
  const [shown, setShown] = useState(null);

  useEffect(() => {
    if (!data || quiet || shown) return;
    const seen = recall(SEEN) ?? [];
    for (const { bond, surprises } of data) {
      const found = fresh(surprises, me, bond, seen);
      if (!found) continue;
      keep(SEEN, [...seen, mark(me, bond, found)].slice(-100));
      if (path !== `/bonds/${bond.id}`) setShown({ bond, from: found.made_by });
      return;
    }
  }, [data, quiet, shown, path, me]);

  if (!shown || path === `/bonds/${shown.bond.id}`) return null;
  return (
    <Island user={shown.from} onClose={() => setShown(null)} onOpen={() => navigate(`/bonds/${shown.bond.id}`)}>
      <strong>{shown.from.display_name}</strong> 准备了一份惊喜
    </Island>
  );
}
