import { cx } from "./cx.js";

// 一组列表：可以带一个小标题，里面放 Row。
export function List({ title, className, children, ...rest }) {
  const list = (
    <ul {...rest} className={cx("ui-list", className)}>
      {children}
    </ul>
  );
  if (!title) return list;
  return (
    <div className="ui-listgroup">
      <h3>{title}</h3>
      {list}
    </div>
  );
}

// 一行：左边头像，中间标题和说明，右边状态或按钮。给了 href 就整行可点。children 直接换掉整行的内容。
export function Row({ href, lead, title, note, end, className, children }) {
  const inside = children ?? (
    <>
      {lead}
      <span className="ui-row-text">
        <strong>{title}</strong>
        {note && <span>{note}</span>}
      </span>
      {end && <span className="ui-row-end">{end}</span>}
      {href && (
        <svg className="ui-row-more" width="8" height="14" viewBox="0 0 8 14" aria-hidden="true">
          <path d="M1.5 1.5 6.5 7l-5 5.5" />
        </svg>
      )}
    </>
  );
  return (
    <li className={className}>
      {href ? (
        <a className="ui-row" href={href}>
          {inside}
        </a>
      ) : (
        <div className="ui-row">{inside}</div>
      )}
    </li>
  );
}
