import { useEffect, useState } from "react";
import { copy } from "../lib/copy.js";
import { Avatar, avatarHue } from "../ui/index.js";
import { pieces } from "./cards.js";

const SAID = 1800; // 「复制好了」留多少毫秒

// 一张名片。颜色跟着这个人走；children 代替写的那句话。
export function Card({ user, text, copyable = false, children }) {
  return (
    <article className="cards-card" style={{ "--hue": avatarHue(user.avatar_hue) }}>
      <header>
        <strong>{user.display_name}</strong>
        <Avatar user={user} size={48} />
      </header>
      {children ?? <Words text={text} copyable={copyable} />}
    </article>
  );
}

// 翻过来的那一面：换成之前，看不到写了什么
export const CardBack = ({ user }) => (
  <div className="cards-card cards-back" style={{ "--hue": avatarHue(user.avatar_hue) }} aria-hidden="true">
    <i />
    <i />
  </div>
);

function Words({ text, copyable }) {
  if (!text) return <p className="cards-none">只留了名字</p>;
  if (!copyable) return <p>{text}</p>;
  const parts = pieces(text);
  return (
    <p>
      {parts.map((part, i) => (part.copy ? <Copy key={i} text={part.text} /> : part.text))}
      {!parts.some((part) => part.copy) && <Copy text={text} label="复制" />}
    </p>
  );
}

function Copy({ text, label }) {
  const [said, setSaid] = useState(null);
  useEffect(() => {
    if (!said) return undefined;
    const timer = setTimeout(() => setSaid(null), SAID);
    return () => clearTimeout(timer);
  }, [said]);
  return (
    <button
      type="button"
      className="cards-copy"
      aria-label={`复制 ${text}`}
      onClick={async () => setSaid((await copy(text)) ? "复制好了" : "没复制上，长按选中")}
    >
      {!label && <span>{text}</span>}
      <small role="status">{said ?? "复制"}</small>
    </button>
  );
}
