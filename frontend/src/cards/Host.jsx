import { useEffect, useRef } from "react";
import { useApp, useLoad } from "../lib/app.jsx";
import { Button, ErrorBoundary, Island } from "../ui/index.js";
import { api } from "./api.js";
import { mark, nextAsk, nextFresh, withPerson } from "./cards.js";
import { clear, set, useCards, useSwap } from "./store.js";
import { Swapped } from "./Swapped.jsx";
import { Writer } from "./Writer.jsx";
import "./cards.css";

// 每个页面都有这一份，它坏了不能带倒整个页面
export default function Host(props) {
  return (
    <ErrorBoundary name="名片">
      <Always {...props} />
    </ErrorBoundary>
  );
}

// 一直在的那一份：读名片、弹出「想和你交换」、换到时把两张卡摆到眼前。
function Always({ path, quiet }) {
  const { me, navigate } = useApp();
  const { data, error } = useLoad(api.all);
  const { mine, people, writing, showing, asked } = useCards();
  const played = useRef(new Set()); // 服务记下「弹过了」之前，页面可能又读了一次

  useEffect(() => clear, []);
  useEffect(() => set(data ? { ...data, error: null } : { error }), [data, error]);

  // 换到了：不管是谁后点的，两边都演
  useEffect(() => {
    if (showing || !people) return;
    const fresh = nextFresh(people, played.current);
    if (!fresh || (writing && writing.id !== fresh.user.id)) return;
    set({ people: remember(played, people, fresh), showing: { id: fresh.user.id, play: true }, writing: null });
  }, [people, showing, writing]);

  // 每个人只弹一次；没理会的，首页和名片页里一直有
  useEffect(() => {
    if (asked !== null || quiet || showing || writing || path === "/cards") return;
    const next = nextAsk(people, played.current);
    if (!next) return;
    set({ people: remember(played, people, next), asked: next.user.id });
  }, [people, asked, quiet, showing, writing, path]);

  const asking = withPerson(people, asked);
  const got = showing && withPerson(people, showing.id);
  useEffect(() => {
    if (asked !== null && asking?.state !== "asking") set({ asked: null });
    if (showing && got?.state !== "swapped") set({ showing: null }); // 对方收回了
  }, [asked, asking, showing, got]);

  const close = () => set({ showing: null });
  return (
    <>
      {asking?.state === "asking" && <Asked key={`asked-${asked}`} user={asking.user} />}
      {writing && <Writer key={`writing-${writing.id}`} user={writing} me={mine?.user ?? me} />}
      {got?.state === "swapped" && mine && (
        <Swapped
          key={`got-${mark(got)}`}
          entry={got}
          mine={mine}
          play={showing.play}
          onClose={close}
          onAll={() => {
            close();
            navigate("/cards");
          }}
        />
      )}
    </>
  );
}

// 弹过了：告诉服务，手上这份也跟着改
function remember(played, people, entry) {
  played.current.add(mark(entry));
  api.told(entry.user.id).catch(() => {}); // 没记上，最多下次打开再弹一回
  return people.map((p) => (p === entry ? { ...p, told: true } : p));
}

function Asked({ user }) {
  const { toast } = useApp();
  const { busy, error, start, refuse } = useSwap(user);
  useEffect(() => {
    if (error) toast(error.message, "error");
  }, [error]);
  return (
    <Island
      user={user}
      onClose={() => set({ asked: null })}
      actions={
        <>
          <Button className="cards-no" busy={busy === "refuse"} onClick={refuse}>
            不用了
          </Button>
          <Button busy={busy === "offer"} onClick={start}>
            交换
          </Button>
        </>
      }
    >
      <strong>{user.display_name}</strong> 想和你交换名片
    </Island>
  );
}
