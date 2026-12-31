import { useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { useApp } from "../lib/app.jsx";
import { pulse, useMood } from "../lib/mood.js";
import { canRecord, record } from "../lib/record.js";
import { isStill } from "../motion/index.js";
import { Button, Input, InputRow, Notice, Page, PageHeader } from "../ui/index.js";
import { asked, isLast, withoutQuestions } from "./talk.js";
import "./talk.css";

const PACE = 45; // 每个字的毫秒数

// 和这台电脑上的 AI 说几句。不保存，说几轮就收尾。
export default function Talk() {
  const { navigate, setRest } = useApp();
  const [lines, setLines] = useState([]); // 说完的往来
  const [live, setLive] = useState(null); // 正在说的 {said, words}
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState(""); // 平静地说明哪里没成
  const [end, setEnd] = useState(null); // done 收尾 | support 求助 | none 没有模型
  const control = useRef(null);
  const input = useRef(null);
  const foot = useRef(null);
  const again = useRef(false);
  useMood({ dawn: 0.5, meet: 0.3, calm: 0.4 });

  useEffect(() => () => control.current?.abort(), []);
  useEffect(() => {
    foot.current.scrollIntoView({ block: "nearest" }); // 新版 Chrome 会返回 Promise，不能当成清理函数
  }, [lines, live, end]);
  // 说完以后输入框重新出现，光标还在里面
  useEffect(() => {
    if (!live && again.current) input.current?.focus();
  }, [live]);

  async function say() {
    const said = draft.trim();
    if (!said || live) return;
    const last = isLast(lines);
    const abort = new AbortController();
    control.current = abort;
    again.current = true;
    setDraft("");
    setNote("");
    setLive({ said, words: "" });
    pulse(0.6);

    // 收到的先存着，按说话的快慢一个字一个字放出来
    let heard = "";
    let ready = !last; // 收尾那句要先看完整，去掉问句再放
    let complete = false;
    const spoken = new Promise((resolve) => {
      let shown = 0;
      const timer = setInterval(() => {
        const words = [...(ready ? heard : "")];
        if (abort.signal.aborted) return clearInterval(timer);
        if (shown < words.length) {
          shown = isStill() ? words.length : shown + 1;
          setLive({ said, words: words.slice(0, shown).join("") });
        } else if (complete) {
          clearInterval(timer);
          resolve();
        }
      }, PACE);
    });

    try {
      const { support } = await api.talk(asked(said, last), lines, (text) => (heard += text), abort.signal);
      if (last && !support) heard = withoutQuestions(heard) || "去吧。";
      if (!heard.trim()) throw new Error("它没有说出话来。");
      ready = complete = true;
      await spoken;
      if (abort.signal.aborted) return;
      setLines([...lines, { role: "user", content: said }, { role: "assistant", content: heard }]);
      setLive(null);
      if (support) setEnd("support");
      else if (last) setEnd("done");
    } catch (error) {
      if (abort.signal.aborted) return;
      abort.abort();
      setLive(null);
      if (error.status === 501) setEnd("none");
      else {
        setDraft(said);
        setNote(`${error.message}写的还在，不着急。`);
      }
    }
  }

  return (
    <Page>
      <PageHeader back={{ href: "#/tree", label: "主页" }} title="说说话" lead="是 AI，不是真人。说过的不保存。" />
      <div className="talk-log" role="log" aria-label="说过的话" aria-busy={Boolean(live)}>
        {lines.map((line, i) => (
          <Line key={i} mine={line.role === "user"}>
            {line.content}
          </Line>
        ))}
        {live && (
          <>
            <Line mine>{live.said}</Line>
            <Line>{live.words || <span className="talk-wait">正在想</span>}</Line>
          </>
        )}
      </div>

      {end === "none" && (
        <Notice title="这台电脑上现在没有能说话的 AI">
          想说的事，也可以<a href="#/tree">直接记下来</a>。
        </Notice>
      )}
      {end === "support" && (
        <p>
          <Button href="#/tree">回到主页</Button>
        </p>
      )}
      {end === "done" && (
        <div className="talk-end">
          <p>就说到这里。</p>
          <Button
            autoFocus
            variant="primary"
            onClick={() => {
              setRest(true);
              navigate("/tree");
            }}
          >
            好了
          </Button>
        </div>
      )}
      {!end && !live && (
        <InputRow
          onSubmit={(event) => {
            event.preventDefault();
            say();
          }}
        >
          <Input
            ref={input}
            aria-label="想说的话"
            placeholder="想到什么说什么"
            autoComplete="off"
            maxLength={300}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button type="submit" variant="primary" disabled={!draft.trim()}>
            说
          </Button>
        </InputRow>
      )}
      {!end && !live && canRecord() && <Mic onText={setDraft} onNote={setNote} />}
      <p className="talk-note" role="status">
        {note}
      </p>
      <div ref={foot} />
    </Page>
  );
}

function Line({ mine = false, children }) {
  return (
    <p className="talk-line" data-mine={mine}>
      <span>{mine ? "我" : "AI"}</span>
      {children}
    </p>
  );
}

// 按一下开始，再按一下停；听到的字放进输入框，由人看过再发。
function Mic({ onText, onNote }) {
  const [state, setState] = useState("idle"); // idle | on | busy
  const taking = useRef(null);
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      taking.current?.cancel();
    };
  }, []);

  async function start() {
    onNote("");
    setState("busy");
    try {
      const take = await record(stop);
      if (gone.current) return take.cancel();
      taking.current = take;
      setState("on");
    } catch {
      setState("idle");
      onNote("没有用上麦克风，打字也一样。");
    }
  }

  async function stop() {
    const take = taking.current;
    if (!take) return;
    taking.current = null;
    setState("busy");
    try {
      const { text } = await api.listen(await take.stop());
      if (gone.current) return;
      if (text) onText(text);
      else onNote("没有听清，打字也一样。");
    } catch (error) {
      if (!gone.current) onNote(error.status === 501 ? "这台电脑现在听不了，打字也一样。" : (error.message ?? "没有听清。"));
    }
    if (!gone.current) setState("idle");
  }

  return (
    <div className="talk-mic">
      <Button busy={state === "busy"} aria-pressed={state === "on"} onClick={state === "on" ? stop : start}>
        {state === "on" ? "说完了" : state === "busy" ? "正在听写" : "用麦克风说"}
      </Button>
      <span>录音只在这台电脑上转成文字，不保存。</span>
    </div>
  );
}
