import { useState } from "react";
import { useAction } from "../lib/action.js";
import { useApp, useLoad } from "../lib/app.jsx";
import { Slot } from "../lib/parts.jsx";
import { Button, Checkbox, Confirm, ErrorNote, PageHeader } from "../ui/index.js";
import { api } from "./api.js";
import { asked, nameOf, SHARED, stateOf } from "./bonds.js";
import { Picture } from "./Picture.jsx";
import { Shares } from "./Shares.jsx";

// 共同的家。分开以后是同一个地方，只是安静下来。
export function Home({ bond }) {
  const memory = bond.state === "memory";
  const waiting = asked(bond.people);
  const lead = memory
    ? "这里留着分开之前写下的事。"
    : bond.state === "waiting"
      ? `${stateOf(bond)}。答应以后，${SHARED}`
      : "两边的事，放在同一个地方。";
  return (
    <>
      <Picture bond={bond}>
        <PageHeader title={nameOf(bond)} lead={bond.kind === "family" && bond.state === "together" ? "一家人的事，放在同一个地方。" : lead} />
        {bond.state === "together" && waiting.length > 0 && (
          <p className="bonds-quiet">还在等 {waiting.map((p) => p.user.display_name).join("、")} 回答</p>
        )}
      </Picture>
      <Slot name="bonds.one" bond={bond} />
      <Shares bond={bond} />
      {!memory && bond.kind !== "couple" && <More bond={bond} />}
      {memory ? <PutAway bond={bond} /> : <Leave bond={bond} />}
    </>
  );
}

// 一家人里再添一个现场的人
function More({ bond }) {
  const { data } = useLoad(api.nearby);
  const { busy, error, run } = useAction();
  const inside = new Set(bond.people.map((p) => p.user.id));
  const others = data?.people.filter((p) => !inside.has(p.user.id)) ?? [];
  if (!others.length) return null;
  return (
    <section className="bonds-more">
      <h2>再邀请一个人</h2>
      <div className="bonds-row">
        {others.map(({ user }) => (
          <Button key={user.id} busy={busy === user.id} onClick={() => run(user.id, () => api.invite(bond.id, user.id))}>
            邀请 {user.display_name}
          </Button>
        ))}
      </div>
      {error && <ErrorNote error={error} />}
    </section>
  );
}

function Leave({ bond }) {
  const { navigate } = useApp();
  const { error, run } = useAction();
  const [open, setOpen] = useState(false);
  const [hideMine, setHideMine] = useState(false);
  const couple = bond.kind === "couple";
  const waiting = bond.state === "waiting";
  const label = waiting ? "撤回邀请" : couple ? "分开" : bond.kind === "family" ? "离开这个家" : "离开";
  const leave = () =>
    run("leave", () => api.leave(bond.id, hideMine), (left) => !left && navigate("/connections")).then(() => setOpen(false));
  return (
    <footer className="bonds-foot">
      <Button onClick={() => setOpen(true)}>{label}</Button>
      {error && <ErrorNote error={error} />}
      <Confirm
        open={open}
        title={waiting ? "撤回这份邀请？" : couple ? `和 ${bond.people[0]?.user.display_name ?? "对方"} 分开` : `离开「${nameOf(bond)}」`}
        body={
          waiting ? (
            "撤回后，两边都不会留下什么。"
          ) : (
            <>
              <p>
                {couple ? "这里会成为你们各自的一份回忆" : "这里会成为你的一份回忆，其他人照旧"}
                ，留着分开之前写下的事。之后新写的，彼此看不到；以前那些事如果改了标题或点亮，对方仍会看到。
              </p>
              <label className="bonds-check">
                <Checkbox checked={hideMine} onChange={setHideMine} />
                把我的都藏起来，对方的回忆里就没有它们
              </label>
            </>
          )
        }
        confirmLabel={waiting ? "撤回" : couple ? "分开" : "离开"}
        onConfirm={leave}
        onCancel={() => setOpen(false)}
      />
    </footer>
  );
}

function PutAway({ bond }) {
  const { navigate } = useApp();
  const { busy, error, run } = useAction();
  const away = bond.put_away;
  return (
    <footer className="bonds-foot">
      <Button
        busy={Boolean(busy)}
        onClick={() => run("away", () => api.putAway(bond.id, !away), () => !away && navigate("/connections"))}
      >
        {away ? "拿出来" : "收起来"}
      </Button>
      <p className="bonds-quiet">{away ? "现在是收起来的。" : "收起来以后不再出现，「连接」页最下面能找回。"}只有你自己看得到这个选择。</p>
      {error && <ErrorNote error={error} />}
    </footer>
  );
}
