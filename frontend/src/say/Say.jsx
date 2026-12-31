import { useRef, useState } from "react";
import { api } from "./api.js";
import { useApp } from "../lib/app.jsx";
import { pulse } from "../lib/mood.js";
import { wishOf } from "../lib/wish.js";
import { Button, Input, InputRow } from "../ui/index.js";
import "./say.css";

// 全部是虚构的例子。
const PHRASES = ["最近总想有人陪着", "记下：去海边捡一次贝壳", "谁和我一样"];

// 一句话入口：不用找按钮，说出来就行。听不懂时会直说，不假装听懂。
export default function Say() {
  const { bump, navigate, toast } = useApp();
  const [text, setText] = useState("");
  const [reply, setReply] = useState(null); // {id, spoken, offer}
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const count = useRef(0);

  async function run(work) {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } catch (error) {
      toast(error.message, "error");
    }
    setBusy(false);
  }

  const say = (words) =>
    run(async () => {
      pulse(0.8);
      const answer = await api.say(words);
      setText("");
      if (answer.changed) bump();
      if (answer.navigate) navigate(answer.navigate);
      setReply({ id: ++count.current, words, ...answer });
    });

  // 听不出是要做什么：问一句是做成的还是想做的，点一下就记
  const record = (words, status) =>
    run(async () => {
      const title = (status === "open" && wishOf(words)) || words;
      const item = await api.createItem({ title, status });
      bump();
      setReply({ id: ++count.current, spoken: `记下了：${item.title}` });
    });

  const begin = (offer) =>
    run(async () => {
      const exploration = await api.startExploration(offer.item_id);
      bump();
      navigate(`/explore/${exploration.id}`);
    });

  return (
    <section className="say" aria-label="说一句">
      <div className="say-reply" aria-live="polite">
        {reply && (
          <div key={reply.id}>
            <p className="ui-reveal">{reply.spoken}</p>
            {reply.offer && (
              <Button variant="link" onClick={() => begin(reply.offer)}>
                从「{reply.offer.title}」开始
              </Button>
            )}
            {reply.record && (
              <div className="say-record">
                {[["done", "做成了"], ["open", "想做"]].map(([status, label]) => (
                  <Button key={status} variant={(status === "open") === Boolean(wishOf(reply.words)) ? "primary" : "quiet"} onClick={() => record(reply.words, status)}>
                    {label}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <InputRow
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) say(text.trim());
          else input.current.focus();
        }}
      >
        <Input
          ref={input}
          aria-label="想说什么"
          placeholder="说一句。此刻心里在想什么？"
          autoComplete="off"
          maxLength={1000}
          value={text}
          readOnly={busy}
          onChange={(event) => {
            setText(event.target.value);
            pulse(0.16);
          }}
        />
        <Button type="submit" busy={busy}>
          说
        </Button>
      </InputRow>
      {!reply && (
        <ul className="say-phrases" aria-label="可以这样说">
          {PHRASES.map((phrase) => (
            <li key={phrase}>
              <Button variant="link" onClick={() => say(phrase)}>
                {phrase}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
