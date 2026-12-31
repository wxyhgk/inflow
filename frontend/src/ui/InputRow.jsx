import { cx } from "./cx.js";

// 一行：输入框加一个按钮。说一句、打招呼、报数字都用它，是一个 form。
export const InputRow = ({ className, ...rest }) => <form {...rest} className={cx("ui-inputrow", className)} />;
