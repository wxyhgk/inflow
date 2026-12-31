import { useEffect, useState } from "react";
import { quoteToday } from "./api.js";
import { signed } from "./quotes.js";
import "./quotes.css";

// 今年还有好些事没做：首页上一句打气的话，一天一句。没有就什么也不显示。
export function Today({ items }) {
  const [quote, setQuote] = useState(null);
  const left = items?.filter((item) => item.status !== "done").length;
  useEffect(() => {
    if (left === undefined) return;
    let gone = false;
    quoteToday().then((found) => gone || setQuote(found), () => {});
    return () => {
      gone = true;
    };
  }, [left]);
  if (!quote) return null;
  return (
    <p className="quotes-today ui-reveal">
      {quote.text}
      <small>{signed(quote)}</small>
    </p>
  );
}
