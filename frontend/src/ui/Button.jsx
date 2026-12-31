import { Button as Base } from "@base-ui/react/button";
import { cx } from "./cx.js";

// variant：primary 主按钮，一屏最多一个；quiet 次按钮；danger 危险；link 只有字，用在列表行里；choice 几个里挑，配 aria-pressed。
// 默认 type="button"；表单里的提交按钮要写 type="submit"。给了 href 就是一个长得一样的链接。
export function Button({ variant = "quiet", busy = false, className, onClick, ...rest }) {
  if (rest.href) return <a {...rest} className={cx("ui-button", `ui-button-${variant}`, className)} onClick={onClick} />;
  return (
    <Base
      {...rest}
      className={cx("ui-button", `ui-button-${variant}`, className)}
      // 忙碌时不用 disabled，否则键盘焦点会丢。
      aria-disabled={busy || undefined}
      aria-busy={busy || undefined}
      onClick={(event) => {
        if (busy) event.preventDefault();
        else onClick?.(event);
      }}
    />
  );
}
