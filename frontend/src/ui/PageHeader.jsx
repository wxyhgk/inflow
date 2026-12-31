import { useEffect, useRef } from "react";
import { claimTitleFocus } from "../lib/focus.js";
import { Back } from "./Back.jsx";

// back: {href, label}，返回去哪。每一页都放在标题上面。
export function PageHeader({ title, lead, back, children }) {
  const heading = useRef(null);
  useEffect(() => claimTitleFocus(heading.current), []);
  return (
    <header className="ui-pageheader">
      <div>
        {back && <Back href={back.href}>{back.label}</Back>}
        <h1 ref={heading} className="ui-reveal" tabIndex={-1}>
          {title}
        </h1>
        {lead && <p className="ui-pageheader-lead">{lead}</p>}
      </div>
      {children && <div className="ui-pageheader-actions">{children}</div>}
    </header>
  );
}
