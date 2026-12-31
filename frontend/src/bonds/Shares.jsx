import { useState } from "react";
import { useAction } from "../lib/action.js";
import { useApp } from "../lib/app.jsx";
import { Avatar, Button, ErrorNote } from "../ui/index.js";
import { api } from "./api.js";
import { byPerson } from "./bonds.js";

const PAGE = 20;

// 画面里的每件事写成字，也是键盘和读屏用的那一份。自己的每件事可以藏起来。
export function Shares({ bond }) {
  const { me } = useApp();
  return (
    <section className="bonds-shares">
      {byPerson(bond, me).map(({ user, mine, items }) => {
        const hidden = items.filter((i) => i.hidden).length;
        return (
          <details key={user.id}>
            <summary>
              <Avatar user={user} size={32} />
              <strong>{mine ? "我的事，哪些给看" : `${user.display_name} 的事`}</strong>
              <span>
                {items.length} 件{hidden > 0 && `，藏起来 ${hidden} 件`}
              </span>
            </summary>
            <Things bond={bond} items={items} mine={mine} />
          </details>
        );
      })}
    </section>
  );
}

function Things({ bond, items, mine }) {
  const [count, setCount] = useState(PAGE);
  const { busy, error, run } = useAction();
  return (
    <>
      {error && <ErrorNote error={error} />}
      <ul>
        {items.slice(0, count).map(({ id, title, status, hidden }) => (
          <li key={id} data-hidden={hidden}>
            <span>
              {title}
              <small>{hidden ? "只有我看得到" : status === "done" ? "做到了" : "还没做"}</small>
            </span>
            {mine && (
              <Button
                aria-label={`${hidden ? "给看" : "藏起来"}：${title}`}
                busy={busy === id}
                onClick={() => run(id, () => api.hide(bond.id, id, !hidden))}
              >
                {hidden ? "给看" : "藏起来"}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {items.length > count && <Button onClick={() => setCount(items.length)}>全部 {items.length} 件</Button>}
    </>
  );
}
