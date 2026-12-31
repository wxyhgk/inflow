import { useEffect, useRef, useState } from "react";
import { useApp } from "../lib/app.jsx";
import { Button, Notice, Overlay } from "../ui/index.js";
import { api } from "./api.js";
import { call } from "./call.js";
import { Orb } from "./Orb.jsx";
import { listen } from "./sound.js";

const WORDS = { connecting: "接通中", listening: "说吧", hearing: "在听", speaking: "AI 在说" };

export default function Room({ onClose }) {
  const { bump } = useApp();
  const [round, setRound] = useState(0); // 重试一次就加一
  const [state, setState] = useState("connecting");
  const [noted, setNoted] = useState(null); // 刚记下的那件
  const [end, setEnd] = useState(null); // {why, text}
  const sound = useRef(null);
  const line = useRef(null);
  const player = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    let gone = false;
    const quiet = () => {
      sound.current?.close();
      sound.current = null;
    };
    setState("connecting");
    setNoted(null);
    setEnd(null);
    line.current = call(api, {
      state: (next) => gone || setState(next),
      item: (item) => {
        bump();
        if (!gone) setNoted(item);
      },
      voices: (both) => {
        quiet();
        sound.current = listen(both, player.current);
      },
      end: (how) => {
        quiet();
        if (gone) return;
        if (how.why === "hangup") close.current();
        else setEnd(how);
      },
    });
    const leave = () => line.current.hangup();
    window.addEventListener("pagehide", leave);
    return () => {
      gone = true;
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [round]);

  const leave = () => (end ? onClose() : line.current.hangup());

  return (
    <Overlay label="和 AI 说话" className="live-room" onClose={leave} data-state={end ? "ended" : state}>
      <audio ref={player} />
      {noted && end?.why !== "support" && (
        <p key={noted.id} className="live-noted" role="status">
          {noted.status === "done" ? "做到了" : "想做"} · {noted.title}
        </p>
      )}
      {end?.why === "support" ? (
        <Notice tone="support">{end.text}</Notice>
      ) : (
        <>
          <Orb sound={sound} speaking={state === "speaking"} moving={!end} />
          <p className="live-state" role="status">
            {end ? (end.why === "limit" ? "先聊到这儿。" : end.text) : WORDS[state]}
          </p>
        </>
      )}
      <small className="live-where">声音会发给境外的 OpenAI，记事用 Claude</small>
      <div className="live-actions">
        {end?.why === "error" && (
          <Button variant="primary" onClick={() => setRound(round + 1)}>
            重试
          </Button>
        )}
        <Button className="live-hangup" onClick={leave}>
          {end ? "好了" : "挂断"}
        </Button>
      </div>
    </Overlay>
  );
}
