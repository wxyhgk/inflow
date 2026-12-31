import { useApp, useLoad } from "../lib/app.jsx";
import { useRefocus } from "../lib/focus.js";
import { useMood } from "../lib/mood.js";
import { ErrorNote, Loading, Notice, PageHeader } from "../ui/index.js";
import { api } from "./api.js";
import { Home } from "./Home.jsx";
import { Invitation } from "./Invitation.jsx";
import { Rows } from "./List.jsx";
import "./bonds.css";

// #/bonds/编号 是一个共同的家（或一份邀请、一份回忆），#/bonds 是收起来的回忆
export default function Bonds({ bondId }) {
  const { data: bonds, error, reload } = useLoad(api.bonds);
  const bond = bonds?.find((b) => b.id === bondId);
  const focus = useRefocus(bond?.state);
  useMood(bond?.state === "memory" ? { dawn: 0.45, calm: 0.5 } : { dawn: 0.8, meet: 0.8, calm: 0.2 });

  let content;
  if (!bonds) content = error ? <ErrorNote error={error} onRetry={reload} /> : <Loading />;
  else if (!bondId) content = <Away bonds={bonds} />;
  else if (!bond) content = <Notice title="这里已经没有内容了">邀请可能被撤回了，或者没有答应。</Notice>;
  else content = bond.state === "invited" ? <Invitation bond={bond} /> : <Home key={bond.id} bond={bond} />;

  return (
    <div className="bonds-page" ref={focus} tabIndex={-1}>
      <p className="bonds-back">
        <a href="#/connections">全部连接</a>
      </p>
      {content}
    </div>
  );
}

function Away({ bonds }) {
  const away = bonds.filter((b) => b.put_away);
  return (
    <>
      <PageHeader title="收起来的回忆" lead={away.length ? undefined : "这里是空的。"} />
      <Rows bonds={away} />
    </>
  );
}
