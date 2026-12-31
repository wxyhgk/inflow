import { useEffect, useState } from "react";
import { quoteFor } from "./api.js";
import { Button } from "../ui/index.js";
import { signed } from "./quotes.js";
import "./quotes.css";

// 一件事旁边的一句话。没有贴切的、读不到时，用 otherwise；没给 otherwise 就什么也不显示，也不解释。
//   ready 为 false 时先不露面，但已经去取了；settled 为 true 时不给「换一句」
export function Quote({ item, ready = true, settled = false, otherwise = null }) {
  const [quote, setQuote] = useState(undefined); // undefined 还没取到，null 没有
  const [seen, setSeen] = useState([]);
  const [last, setLast] = useState(settled); // 没有别的句子了

  useEffect(() => {
    let gone = false;
    setQuote(undefined);
    setSeen([]);
    setLast(settled);
    quoteFor(item.id).then(
      (found) => gone || setQuote(found),
      () => gone || setQuote(null),
    );
    return () => {
      gone = true;
    };
  }, [item.id]);

  async function another() {
    const skip = [...seen, quote.id];
    const next = await quoteFor(item.id, skip).catch(() => null);
    if (!next) return setLast(true);
    setSeen(skip);
    return setQuote(next);
  }

  if (!ready || quote === undefined) return null;
  if (!quote) return otherwise;
  return (
    <figure className="quotes">
      <blockquote key={quote.id} className="ui-reveal">
        {quote.text}
      </blockquote>
      <figcaption>
        <span>{signed(quote)}</span>
        {!last && (
          <Button variant="link" onClick={another}>
            换一句
          </Button>
        )}
      </figcaption>
      {quote.origin && (
        <details key={`${quote.id}-origin`}>
          <summary>原文</summary>
          <p>{quote.origin}</p>
          {quote.translation && <small>译文：{quote.translation}</small>}
        </details>
      )}
    </figure>
  );
}

// 刚记完一件事：只说一句，不再给别的可点
export const Grown = (props) => <Quote {...props} settled />;
