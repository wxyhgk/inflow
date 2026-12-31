import { useEffect, useState } from "react";
import { useApp, useLoad } from "../lib/app.jsx";
import { keep, recall } from "../lib/keep.js";
import { Island } from "../ui/index.js";
import { api } from "./api.js";
import { inviter, kindOf, mark, nextInvitation, SEEN } from "./bonds.js";

// 有人邀请你时弹出来的一条。每份邀请只弹一次；「连接」里一直有。
export default function Invited({ path, quiet }) {
  const { me, navigate } = useApp();
  const { data } = useLoad(api.bonds);
  const [shown, setShown] = useState(null);

  // 正弹着的这份；已经回答或撤回了就没有，下一份才弹得出来
  const bond = nextInvitation(data?.filter((b) => b.id === shown) ?? [], me, [], path);

  useEffect(() => {
    if (!data || quiet || bond) return;
    const seen = recall(SEEN) ?? [];
    const next = nextInvitation(data, me, seen, path);
    if (!next) return;
    keep(SEEN, [...seen, mark(me, next)].slice(-100));
    setShown(next.id);
  }, [data, quiet, bond, path, me]);

  if (!bond) return null;
  const from = inviter(bond);
  return (
    <Island
      key={bond.id}
      user={from}
      onClose={() => setShown(null)}
      onOpen={() => {
        setShown(null);
        navigate(`/bonds/${bond.id}`);
      }}
    >
      <strong>{from.display_name}</strong> {kindOf(bond.kind).asks}
    </Island>
  );
}
