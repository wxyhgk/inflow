import { useEffect, useState } from "react";
import { Button, QrCode } from "../ui/index.js";
import { api } from "./api.js";

const HERE = /^(localhost|127\.0\.0\.1|\[::1\])$/;
// 放在子目录里（例如 GitHub Pages）时，网址要带上那一层
export const siteOf = ({ origin, pathname }) => origin + pathname.replace(/\/[^/]*$/, "");

// 别的设备要打开的网址。这台电脑自己用 localhost 打开时，问服务它在 Wi-Fi 上的地址；没开局域网就只有四位数。
// mine 带着自己的身份，扫了就是同一个人；拿不到（不是在主人的电脑上）就没有。
export function useBase() {
  const [base, setBase] = useState(HERE.test(location.hostname) ? null : siteOf(location));
  useEffect(() => {
    if (!base) api.door().then(({ url }) => setBase(url), () => {});
  }, []);
  return base;
}

export const showUrl = (base, kind) => `${base}/#/show/${kind}`;

export function Code({ code, demo }) {
  const base = useBase();
  const [mine, setMine] = useState(null);
  useEffect(() => {
    if (!demo) api.myLink().then(({ url }) => setMine(url && `${url}#/wall/${code}`), () => {});
  }, []);
  const [own, setOwn] = useState(false);
  const theirs = base && (demo ? showUrl(base, demo) : `${base}/#/wall/${code}`);
  const url = own ? mine : theirs;
  if (demo && !url) return null;
  return (
    <div className="wall-card">
      {url && <QrCode text={url} edge={3} label={own ? "二维码：我的屏" : `二维码：${url}`} />}
      {mine && theirs && (
        <div className="wall-whose" role="group" aria-label="谁的屏来扫">
          <Button aria-pressed={!own} onClick={() => setOwn(false)}>别人的屏</Button>
          <Button aria-pressed={own} onClick={() => setOwn(true)}>我的屏</Button>
        </div>
      )}
      {!demo && <strong aria-label={`四位数 ${code}`}>{code}</strong>}
    </div>
  );
}
