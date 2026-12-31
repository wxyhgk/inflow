import { useEffect, useState } from "react";
import { api } from "./api.js";
import { useApp, useLoad } from "../lib/app.jsx";
import { keep, recall } from "../lib/keep.js";
import { Island } from "../ui/index.js";
import { newsOf, nextNews, SEEN } from "./people.js";
import "./people.css";

const SAYS = { hello: "和你打招呼", yes: "答应了", letter: "给你写信了" };

// 有人打招呼、答应了、来信时，从屏幕顶上弹出来的一条。每件只弹一次，刷新也不再弹；「连接」里一直有。
export default function Hello({ path, quiet }) {
  const { navigate } = useApp();
  const { data } = useLoad(api.connections);
  const [shown, setShown] = useState(null);

  useEffect(() => {
    if (!data || quiet || shown) return;
    const seen = recall(SEEN) ?? [];
    const next = nextNews(data.connections, seen, path);
    if (!next) return;
    keep(SEEN, [...seen, next.mark].slice(-100));
    setShown(next);
  }, [data, quiet, shown, path]);

  const found = shown && data?.connections.find((c) => c.id === shown.id && newsOf(c, path)?.mark === shown.mark);
  useEffect(() => {
    if (shown && data && !found) setShown(null); // 已经看过或回应过了，让出位置给下一条
  }, [shown, data, found]);
  if (!found) return null;
  return (
    <Island key={shown.mark} user={found.other} onClose={() => setShown(null)} onOpen={() => navigate(`/connections/${found.id}`)}>
      <strong>{found.other.display_name}</strong> {SAYS[shown.kind]}
      {shown.kind === "hello" && found.message && <q>{found.message}</q>}
    </Island>
  );
}
