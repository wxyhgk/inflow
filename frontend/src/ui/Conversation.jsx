import { useEffect, useRef, useState } from "react";
import { Button } from "./Button.jsx";
import { ErrorNote } from "./ErrorNote.jsx";
import { Field } from "./Field.jsx";
import { TextArea } from "./Input.jsx";
import { SimTag } from "./SimTag.jsx";

const time = new Intl.DateTimeFormat("zh-CN", {
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

// lines: [{id, mine, body, at, tag}]；onSend 为空时只读。发送失败时草稿留在输入框里。
export function Conversation({ label, lines, name, empty, onSend, inputLabel, note }) {
  const log = useRef(null);
  const count = lines.length;
  useEffect(() => {
    log.current.scrollTop = log.current.scrollHeight;
  }, [count]);

  return (
    <div className="ui-chat">
      <div className="ui-chat-log" role="log" aria-label={label} tabIndex={0} ref={log}>
        {count === 0 && <p className="ui-chat-log-empty">{empty}</p>}
        {lines.map((line) => (
          <div key={line.id} className="ui-chat-line" data-mine={line.mine}>
            <p className="ui-chat-line-meta">
              <span>{line.mine ? "我" : name}</span>
              {line.tag && <SimTag>{line.tag}</SimTag>}
              <time dateTime={line.at}>{time.format(new Date(line.at))}</time>
            </p>
            <p className="ui-chat-line-body">{line.body}</p>
          </div>
        ))}
      </div>
      {onSend && <Composer label={inputLabel} note={note} onSend={onSend} />}
    </div>
  );
}

function Composer({ label, note, onSend }) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function send() {
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSend(body);
      setDraft("");
    } catch (e) {
      setError(e);
    }
    setBusy(false);
  }

  return (
    <form
      className="ui-chat-form"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <Field label={label} hint={note}>
        <TextArea
          rows={2}
          maxLength={1000}
          value={draft}
          readOnly={busy}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(event) => {
            // keyCode 229：Safari 在确认候选词的那次回车上 isComposing 已经是 false。
            const composing = event.nativeEvent.isComposing || event.keyCode === 229;
            if (event.key === "Enter" && !event.shiftKey && !composing) {
              event.preventDefault();
              send();
            }
          }}
        />
      </Field>
      {error && <ErrorNote error={{ message: `没有发出去：${error.message}草稿还在。` }} />}
      <div className="ui-chat-send">
        <Button type="submit" variant="primary" busy={busy} disabled={!draft.trim()}>
          发送
        </Button>
        <span className="ui-chat-keys">回车发送，Shift + 回车换行</span>
      </div>
    </form>
  );
}
