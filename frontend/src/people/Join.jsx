import { useEffect, useState } from "react";
import { api } from "./api.js";
import { useApp } from "../lib/app.jsx";
import { useMood } from "../lib/mood.js";
import { Button, ErrorNote, Field, Input } from "../ui/index.js";
import "./people.css";

// 现场第一次打开时的整页：写个名字就进来。
export default function Join() {
  const { boot, navigate } = useApp();
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useMood({ dawn: 0.6, meet: 0.3 });

  useEffect(() => {
    document.title = "加入 · inflow";
    api.beforeJoining().then((found) => setNotice(found.notice), setError);
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.join(name.trim());
      if (!window.location.hash.startsWith("#/wall/")) navigate("/tree"); // 扫拼屏的码进来的，留在那面屏
      boot.retry();
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  }

  return (
    <main className="people-join">
      <form onSubmit={submit}>
        <h1 className="ui-reveal">怎么称呼你？</h1>
        <Field label="你的名字">
          <Input autoFocus autoComplete="off" maxLength={12} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Button type="submit" variant="primary" busy={busy} disabled={!name.trim()}>
          进来
        </Button>
        {error && <ErrorNote error={error} />}
        <p className="people-notice">{notice}</p>
      </form>
    </main>
  );
}
