import { cx } from "./cx.js";

// 一页：居中的一栏，里面放 PageHeader 和几个 section，间距一样。要铺开画面的页面不用它。
export const Page = ({ className, ...rest }) => <div {...rest} className={cx("ui-page", className)} />;
