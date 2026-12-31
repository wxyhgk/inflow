import { useState } from "react";
import { useAction } from "../lib/action.js";
import { useApp, useLoad } from "../lib/app.jsx";
import { isStill } from "../motion/index.js";
import { Button, Chip, ErrorNote } from "../ui/index.js";
import { api } from "./api.js";
import { canWrap, madeOf, openedBy } from "./surprises.js";
import { Toy } from "./Toy.jsx";
import "./surprises.css";

// 共同的家里的一块：准备一份惊喜，各自拆开。最近的一份在最前面，画得大一些。
export default function Surprises({ bond }) {
  const { data, error, reload, setData } = useLoad(() => api.surprises(bond.id), [bond.id]);
  const { busy, error: failed, run } = useAction();
  const together = bond.state === "together";
  if (!data) return error ? <ErrorNote error={error} onRetry={reload} /> : null;
  if (!together && !data.length) return null;
  return (
    <section className="surprises">
      <header>
        <h2>惊喜</h2>
        <Chip>由算法生成，没有接商家</Chip>
      </header>
      {together && (
        <div className="surprises-make">
          <p>从大家给看的事里挑两件，做成一件小物。拆开之前，准备的人也不知道里面是什么。</p>
          {canWrap(data, bond) ? (
            <Button
              variant={data.length ? "quiet" : "primary"}
              busy={busy === "wrap"}
              onClick={() => run("wrap", () => api.wrap(bond.id), (made) => setData((all) => [...all, made]))}
            >
              准备一份惊喜
            </Button>
          ) : (
            <p className="surprises-quiet">别人拆开上一份以后，就能准备下一份。</p>
          )}
          {failed && <ErrorNote error={failed} />}
        </div>
      )}
      <ul>
        {data.toReversed().map((surprise) => (
          <Surprise
            key={surprise.id}
            bond={bond}
            surprise={surprise}
            onOpen={(opened) => setData((all) => all.map((s) => (s.id === opened.id ? opened : s)))}
          />
        ))}
      </ul>
    </section>
  );
}

function Surprise({ bond, surprise, onOpen }) {
  const { me } = useApp();
  const { busy, error, run } = useAction();
  const { id, inside, made_by } = surprise;
  const [wasOpen] = useState(Boolean(inside)); // 进来时就拆过的，不再演一遍
  const [told, setTold] = useState(wasOpen);
  const mine = made_by.id === me.id;
  const others = openedBy(surprise, bond);

  return (
    <li>
      <Toy id={id} inside={inside} playing={Boolean(inside) && !wasOpen && !told} onOpened={() => setTold(true)} />
      <div className="surprises-words" role="status" data-told={told || !inside}>
        {!inside && (
          <>
            <h3>{mine ? "我准备的一份惊喜" : `${made_by.display_name} 准备的一份惊喜`}</h3>
            <Button variant="primary" busy={busy === "open"} onClick={() => run("open", () => api.open(bond.id, id), onOpen)}>
              拆开
            </Button>
          </>
        )}
        {inside && (told || isStill()) && (
          <>
            <h3>{inside.name}</h3>
            <p>{madeOf(inside, me, bond)}</p>
          </>
        )}
        {others.length > 0 && (!inside || told) && <p className="surprises-quiet">{others.join("、")} 拆开过了</p>}
        {error && <ErrorNote error={error} />}
      </div>
    </li>
  );
}
