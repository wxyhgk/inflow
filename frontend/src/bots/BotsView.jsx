import { useCallback, useEffect, useRef, useState } from "react";
import { useApp, useLoad } from "../lib/app.jsx";
import { Button, ErrorNote, Input, Loading, QrCode } from "../ui/index.js";
import { api } from "./api.js";
import { into, next, words } from "./bots.js";
import "./bots.css";

const FIRST = { qq: "先去 q.qq.com 建一个机器人" };

function useVisible() {
  const [visible, setVisible] = useState(!document.hidden);
  useEffect(() => {
    const look = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, []);
  return visible;
}

// 一个平台的码：打开就有，过期自己换，接好一个换下一张。另一个平台怎么样都不影响它。
function useScan(platform, guest) {
  const [scan, setScan] = useState(null);
  const visible = useVisible();
  const run = useRef(0);

  const ask = useCallback(async (send) => {
    const id = ++run.current; // 只认最后一次的回答
    try {
      const found = await send();
      if (id === run.current) setScan(found);
    } catch (error) {
      if (id !== run.current) return;
      // 网络抖了一下就下一轮再问，码还在
      setScan((now) => (error.status === 0 && now?.url ? { ...now } : { state: "failed", url: "", note: error.message }));
    }
  }, []);
  const start = useCallback(() => ask(() => api.scan(platform, guest)), [ask, platform, guest]);
  const look = useCallback(() => ask(() => api.look(platform, guest)), [ask, platform, guest]);

  useEffect(() => {
    setScan(null);
    look(); // 刚才那张还能用就接着用
    return () => void run.current++;
  }, [look]);

  useEffect(() => {
    const step = next(scan, guest, visible);
    if (!step) return undefined;
    const timer = setTimeout(step[0] === "start" ? start : look, step[1]);
    return () => clearTimeout(timer);
  }, [scan, guest, visible, start, look]);

  return { scan, start, send: (digits) => ask(() => api.digits(platform, guest, digits)) };
}

function Digits({ note, onSend }) {
  const [text, setText] = useState("");
  return (
    <form
      className="bots-digits"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) onSend(text.trim());
        setText("");
      }}
    >
      <Input autoFocus aria-label="手机上显示的数字" inputMode="numeric" autoComplete="off" maxLength={12} value={text} onChange={(e) => setText(e.target.value)} />
      <Button type="submit" variant="primary">
        好了
      </Button>
      {note && <p role="alert">{note}</p>}
    </form>
  );
}

function Card({ id, label, guest }) {
  const { scan, start, send } = useScan(id, guest);
  const state = scan?.state;
  return (
    <section className="bots-card" data-state={state} aria-label={label}>
      <h2>{label}</h2>
      <div className="bots-square">
        {state === "waiting" ? <QrCode key={scan.url} text={scan.url} label={`${label}二维码`} className="bots-code" />
          : state === "done" ? <strong>好了</strong>
          : state === "failed" ? <Button variant="primary" onClick={start}>换一张</Button>
          : <Loading />}
      </div>
      <p aria-live="polite">{words(scan, label)}</p>
      {state === "pin" && <Digits note={scan.note} onSend={send} />}
      {state === "waiting" && FIRST[id] && <p className="bots-first">{FIRST[id]}</p>}
    </section>
  );
}

// 现场大屏：微信和 QQ 的码并排摆着，走过来直接扫。
export default function BotsView() {
  const { me } = useApp();
  const { data: platforms, error, reload } = useLoad(api.platforms);
  const [guest, setGuest] = useState(me.owner); // 这台电脑多半是投在大屏上给别人扫的

  return (
    <main className="bots">
      <a className="bots-back" href="#/tree">
        返回
      </a>
      {platforms?.length === 0 && <h1>还没打开。启动时加上 --bots</h1>}
      {error && !platforms && <ErrorNote error={error} onRetry={reload} />}
      {platforms?.length > 0 && (
        <>
          <div className="bots-cards">
            {platforms.map((one) => (
              <Card key={one.id} {...one} guest={guest} />
            ))}
          </div>
          <p>{into(guest, me.display_name)}</p>
          {!me.owner && <p className="bots-here">就在这台手机上？试试截图，再从相册里扫</p>}
          {me.owner && (
            <div className="bots-whose" role="group" aria-label="给谁扫">
              <button type="button" aria-pressed={guest} onClick={() => setGuest(true)}>
                现场的人
              </button>
              <button type="button" aria-pressed={!guest} onClick={() => setGuest(false)}>
                我自己
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}
