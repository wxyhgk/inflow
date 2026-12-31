// 电脑上换了新版，开着的页面自己换过去，不用一台一台去刷新。
const EVERY = 5000;
const SETTLE = 1500; // 新文件还在往里放，等它放完

const mark = async () => (await fetch("/app.js", { cache: "no-cache" })).headers.get("etag");

// 正在写字、按着说话或在通话时先不换，下一次再看
export const busy = (page = document) =>
  Boolean(page.activeElement?.value) || Boolean(page.querySelector('.live-room, .tree[data-holding="true"], .tree[data-playing="true"]'));

export function keepFresh({ look = mark, isBusy = busy, reload = () => location.reload(), every = EVERY, settle = SETTLE } = {}) {
  let first = null;
  let gone = false;
  const timer = setInterval(async () => {
    const now = await look().catch(() => null); // 电脑没开或断网：当作没变
    if (!now || gone) return;
    first ??= now;
    if (now === first || isBusy()) return;
    gone = true;
    clearInterval(timer);
    setTimeout(reload, settle);
  }, every);
  return () => clearInterval(timer);
}
