import { cx } from "./cx.js";

// 返回：总在标题上面。corner 给没有页头的整屏页面用，固定在左上角。
export function Back({ href, corner = false, children }) {
  return (
    <a className={cx("ui-back", corner && "ui-back-corner")} href={href}>
      <svg width="9" height="16" viewBox="0 0 9 16" aria-hidden="true">
        <path d="M7.5 1.5 1.5 8l6 6.5" />
      </svg>
      {children}
    </a>
  );
}
