import { useApp } from "../lib/app.jsx";
import { Button, ErrorNote } from "../ui/index.js";
import { inState, withPerson } from "./cards.js";
import { set, useCards, useSwap } from "./store.js";
import "./cards.css";

// 放在一个人身上的按钮，跟着两个人走到哪一步变
export function Swap({ user }) {
  const { people } = useCards();
  const { busy, error, start, refuse, takeBack } = useSwap(user);
  if (!people) return null;
  const name = user.display_name;
  const state = withPerson(people, user.id)?.state;
  return (
    <div className="cards-swap" data-state={state}>
      {!state && (
        <Button aria-label={`和 ${name} 交换名片`} busy={Boolean(busy)} onClick={start}>
          <Two /> 交换名片
        </Button>
      )}
      {state === "waiting" && (
        <>
          <span>等 {name} 也点「交换」</span>
          <Button className="cards-small" aria-label={`不和 ${name} 换了`} busy={Boolean(busy)} onClick={takeBack}>
            收回
          </Button>
        </>
      )}
      {state === "asking" && (
        <>
          <span>想和你交换名片</span>
          <Button className="cards-small" aria-label={`不和 ${name} 交换`} busy={busy === "refuse"} onClick={refuse}>
            不用了
          </Button>
          <Button className="cards-small" variant="primary" aria-label={`和 ${name} 交换`} busy={busy === "offer"} onClick={start}>
            交换
          </Button>
        </>
      )}
      {state === "swapped" && (
        <Button aria-label={`看 ${name} 的名片`} onClick={() => set({ showing: { id: user.id, play: false } })}>
          <Two /> 看名片
        </Button>
      )}
      {state === "declined" && <span>名片这次没有换成</span>}
      {error && <ErrorNote error={error} />}
    </div>
  );
}

// 两张叠着的卡
export const Two = () => (
  <svg className="cards-two" viewBox="0 0 24 20" aria-hidden="true">
    <rect x="8" y="1" width="15" height="11" rx="3" transform="rotate(8 15 6)" />
    <rect x="1" y="7" width="16" height="12" rx="3" />
  </svg>
);

export const WithOther = ({ connection }) => <Swap user={connection.other} />;

// 共同的家里，每个人一行
export function AtHome({ bond }) {
  const { people } = useCards();
  const here = bond.state === "together" ? bond.people.filter((p) => p.state === "together") : [];
  if (!people || !here.length) return null;
  return (
    <section className="cards-home">
      <h2>名片</h2>
      {here.map(({ user }) => (
        <div key={user.id}>
          {here.length > 1 && <strong>{user.display_name}</strong>}
          <Swap user={user} />
        </div>
      ))}
    </section>
  );
}

// 「连接」页最上面：名片夹
export function Folder() {
  const { people } = useCards();
  if (!people) return null;
  const got = inState(people, "swapped").length;
  const asks = inState(people, "asking").length;
  return (
    <p className="cards-folder">
      <a href="#/cards">
        <Two /> 名片{got > 0 && ` ${got} 张`}
        {asks > 0 && <span>{asks} 个人想和你换</span>}
      </a>
    </p>
  );
}

// 首页：弹过以后没理会的，留一行在这里
export function StillAsking() {
  const { navigate } = useApp();
  const { people, asked } = useCards();
  const asks = inState(people, "asking").filter((p) => p.told && p.user.id !== asked);
  if (!asks.length) return null;
  return (
    <div data-stay>{/* 别人在等回话，画面拉近了也不藏 */}
      <button type="button" className="cards-still" onClick={() => navigate("/cards")}>
        <Two /> {asks.length > 1 ? `${asks.length} 个人` : asks[0].user.display_name}想和你交换名片
      </button>
    </div>
  );
}
