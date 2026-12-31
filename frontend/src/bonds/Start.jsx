import { useState } from "react";
import { iconSource } from "../icons/art.js";
import { useAction } from "../lib/action.js";
import { useApp, useLoad } from "../lib/app.jsx";
import { useTheme } from "../themes/index.jsx";
import { Button, Checkbox, ErrorNote, Input } from "../ui/index.js";
import { api } from "./api.js";
import { bondWith, KINDS, nameOf, SHARED, stateOf } from "./bonds.js";
import "./bonds.css";

// 情侣、家人、朋友三个大按钮，点一下就发出邀请
function Kinds({ kinds = KINDS, busy, disabled, onPick }) {
  const { theme } = useTheme();
  return (
    <div className="bonds-kinds" role="group" aria-label="你们是什么关系">
      {kinds.map(({ id, name, icon }) => (
        <Button key={id} data-kind={id} busy={busy === id} disabled={disabled?.(id)} onClick={() => !busy && onPick(id)}>
          <img src={iconSource(icon, theme)} alt="" />
          {name}
        </Button>
      ))}
    </div>
  );
}

// 一条已接受的连接里：说说你们是什么关系
export function Together({ connection: { other } }) {
  const { navigate } = useApp();
  const { data } = useLoad(api.bonds);
  const { busy, error, run } = useAction();
  if (!data) return null;
  const now = KINDS.map(({ id }) => bondWith(data, other.id, id)).filter(Boolean);
  const left = KINDS.filter(({ id }) => !now.some((b) => b.kind === id));
  return (
    <section className="bonds-start">
      <h2>你们是</h2>
      {now.map((bond) => (
        <p key={bond.id}>
          {KINDS.find((k) => k.id === bond.kind).name}，{bond.state === "together" ? nameOf(bond) : stateOf(bond)}。
          <a href={`#/bonds/${bond.id}`}>{bond.state === "together" ? "去共同的家" : "去看看"}</a>
        </p>
      ))}
      {left.length > 0 && (
        <>
          <Kinds kinds={left} busy={busy} onPick={(kind) => run(kind, () => api.start(kind, [other.id]), (made) => navigate(`/bonds/${made.id}`))} />
          <p className="bonds-quiet">{other.display_name} 答应以后，{SHARED}</p>
          {error && <ErrorNote error={error} />}
        </>
      )}
    </section>
  );
}

// 「身边的人」里：选人，再点是什么关系
export function Gather({ people }) {
  const { navigate } = useApp();
  const { busy, error, run } = useAction();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState([]);
  const [name, setName] = useState("");
  const chosen = people.filter((p) => people.length === 1 || picked.includes(p.user.id)).map((p) => p.user.id); // 有人可能刚离开

  if (!open) {
    return (
      <div className="bonds-family">
        <Button onClick={() => setOpen(true)}>情侣、家人、朋友</Button>
      </div>
    );
  }
  return (
    <div className="bonds-family">
      <fieldset>
        <legend>和谁？</legend>
        {people.length === 1
          ? people[0].user.display_name
          : people.map(({ user }) => (
              <label key={user.id} className="bonds-check">
                <Checkbox
                  checked={picked.includes(user.id)}
                  onChange={(on) => setPicked((all) => (on ? [...all, user.id] : all.filter((id) => id !== user.id)))}
                />
                {user.display_name}
              </label>
            ))}
      </fieldset>
      {chosen.length > 1 && (
        <Input
          aria-label="起个名字（选填）"
          placeholder="起个名字，也可以不起"
          autoComplete="off"
          maxLength={12}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      )}
      <Kinds
        busy={busy}
        disabled={(kind) => !chosen.length || (kind === "couple" && chosen.length > 1)}
        onPick={(kind) => run(kind, () => api.start(kind, chosen, chosen.length > 1 ? name.trim() : ""), (made) => navigate(`/bonds/${made.id}`))}
      />
      <p className="bonds-quiet">答应以后，{SHARED}</p>
      {error && <ErrorNote error={error} />}
    </div>
  );
}
