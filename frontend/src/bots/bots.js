// 二维码走到哪一步，码下面说什么。label 是「微信」或「QQ」。
export function words(scan, label) {
  switch (scan?.state) {
    case "waiting":
      return `用手机${label}扫一扫`;
    case "scanned":
      return "扫到了，在手机上点确认";
    case "pin":
      return "填手机上显示的数字";
    case "done":
      return `接好了，去${label}里说一件事`;
    case "failed":
      return scan.note || "没有接上";
    default:
      return scan?.state === "expired" ? "换一张新的" : "稍等";
  }
}

const LOOK = 1500; // 多久问一次扫到没有
const NEXT = 5000; // 给现场的人扫时，接好一个，过一会儿换下一张
const AGAIN = 30000; // 没拿到码，过一会儿自己再试

// 接下来做什么、等多久：[look 或 start, 毫秒]；null 是不用动。页面不在前台时不换也不问。
export function next(scan, guest, visible) {
  if (!scan || !visible) return null;
  switch (scan.state) {
    case "none":
    case "expired":
      return ["start", 0];
    case "failed":
      return ["start", AGAIN];
    case "done":
      return guest ? ["start", NEXT] : null;
    default:
      return ["look", LOOK];
  }
}

// 会记到谁那里，扫之前就要看得见
export const into = (guest, name) => (guest ? "每人扫一次，各记各的" : `记进「${name}」的清单`);
