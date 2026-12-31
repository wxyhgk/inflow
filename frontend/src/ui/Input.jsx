import { Input as Base } from "@base-ui/react/input";
import { cx } from "./cx.js";

// 全站的输入框一个样子，页面不用再写。用法和原生 input、textarea 一样；放进 Field 里会自动接上标签、说明和错误。
export const Input = ({ className, ...rest }) => <Base {...rest} className={cx("ui-input", className)} />;
export const TextArea = ({ className, ...rest }) => (
  <Base render={<textarea />} {...rest} className={cx("ui-input ui-textarea", className)} />
);
