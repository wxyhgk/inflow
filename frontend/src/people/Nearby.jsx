import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { useApp } from "../lib/app.jsx";
import { Avatar, Button, ErrorNote, Input, InputRow, Popover } from "../ui/index.js";
import { Slot } from "../lib/parts.jsx";
import { byName } from "./people.js";
import "./people.css";

const EVERY = 10_000;

function useNearby() {
  const { version } = useApp(); // 对方一答应就变
  const [data, setData] = useState(null);
  const alive = useRef(false);
  const read = useCallback(async () => {
    if (document.hidden) return;
    try {
      const found = await api.nearby();
      if (alive.current) setData(found);
    } catch {
      // 读不到就保持原样，下一轮再试。
    }
  }, []);
  useEffect(() => {
    alive.current = true;
    read();
    const timer = setInterval(read, EVERY);
    document.addEventListener("visibilitychange", read);
    return () => {
      alive.current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", read);
    };
  }, [read]);
  useEffect(() => {
    read();
  }, [version, read]);
  return { data, read };
}

// 主页上的一小行：现在有谁也在。没有别人时什么都不显示。
export default function Nearby() {
  const { data, read } = useNearby();
  if (!data?.people.length) return null;
  const { same_wish } = data;
  const people = byName(data.people);
  return (
    <Popover
      label="身边的人"
      className="ui-button ui-button-quiet people-nearby"
      trigger={
        <>
          <span className="people-faces">
            {people.slice(0, 3).map(({ user }) => (
              <Avatar key={user.id} user={user} size={26} />
            ))}
          </span>
          身边有 {people.length} 个人
        </>
      }
    >
      {same_wish > 0 && <p className="people-same">这里有 {same_wish} 个人和你惦记着同一件事</p>}
      <ul className="people-list">
        {people.map((person) => (
          <Person key={person.user.id} {...person} onHello={read} />
        ))}
      </ul>
      <Slot name="people.nearby" people={people} />
    </Popover>
  );
}

function Person({ user, lamps, connection, onHello }) {
  const [writing, setWriting] = useState(false);
  return (
    <li>
      <div className="people-row">
        <Avatar user={user} size={40} />
        <span className="people-who">
          <strong>{user.display_name}</strong>
          {lamps > 0 && <span>做了 {lamps} 件事</span>}
        </span>
        {!writing && <Next connection={connection} name={user.display_name} onStart={() => setWriting(true)} />}
      </div>
      <Slot name="people.one" user={user} />
      {writing && (
        <HelloForm
          user={user}
          onDone={() => {
            setWriting(false);
            onHello();
          }}
        />
      )}
    </li>
  );
}

function Next({ connection, name, onStart }) {
  if (connection?.status === "accepted") return <Button variant="link" href={`#/connections/${connection.id}`}>写信</Button>;
  if (connection?.status === "pending") return <Button variant="link" href={`#/connections/${connection.id}`}>等待回应</Button>;
  // 婉拒过就不再催
  if (connection?.status === "declined") return <span className="people-quiet">这次没有连上</span>;
  return (
    <Button aria-label={`和 ${name} 打招呼`} onClick={onStart}>
      打招呼
    </Button>
  );
}

function HelloForm({ user, onDone }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.hello(user.id, message.trim());
      onDone();
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  }

  return (
    <InputRow className="people-hello" onSubmit={submit}>
      <Input
        autoFocus
        aria-label={`想对 ${user.display_name} 说的话（选填）`}
        placeholder="说点什么，也可以不说"
        autoComplete="off"
        maxLength={200}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
      />
      <Button type="submit" variant="primary" busy={busy}>
        发出
      </Button>
      {error && <ErrorNote error={error} />}
    </InputRow>
  );
}
