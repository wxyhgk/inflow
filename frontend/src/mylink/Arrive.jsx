import { useCallback, useEffect, useRef, useState } from "react";
import { forget } from "../lib/keep.js";
import { useFeatures } from "../lib/parts.jsx";
import { Button, Loading } from "../ui/index.js";
import { api } from "./api.js";
import { idIn, without } from "./mylink.js";
import "./mylink.css";

// 用自己的链接打开：先认出是谁，再打开整个页面。这里已经是另一个人时，问过才换。
export default function Arrive({ onDone }) {
  const features = useFeatures();
  const [error, setError] = useState(null);
  const id = useRef(idIn(window.location));

  const open = useCallback(async (change) => {
    setError(null);
    try {
      await api.openLink(id.current, change);
      if (change) forget(...features.flatMap(({ keeps }) => keeps ?? [])); // 这些是上一个人留在这台设备上的
      onDone();
    } catch (failure) {
      setError(failure);
    }
  }, []);

  useEffect(() => {
    window.history.replaceState(null, "", without(window.location)); // 截图、投屏时不露出来
    open(false);
  }, [open]);

  const asking = error?.code === "someone_else";
  const offline = error?.status === 0;
  return (
    <main className="mylink">
      {!error && <Loading />}
      {error && <h1 role="alert">{error.message}</h1>}
      {error && (
        <div className="mylink-row">
          {asking && <Button variant="primary" onClick={() => open(true)}>换</Button>}
          {offline && <Button variant="primary" onClick={() => open(false)}>再试一次</Button>}
          {!offline && <Button onClick={onDone}>{asking ? "不换" : "直接进去"}</Button>}
        </div>
      )}
    </main>
  );
}
