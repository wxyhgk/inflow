import { useState } from "react";
import { useApp, useLoad } from "../lib/app.jsx";
import { Button, ErrorNote, Loading, QrCode } from "../ui/index.js";
import { api } from "./api.js";
import { copy } from "./mylink.js";
import "./mylink.css";

// 我的链接：一张码，一个复制。别的设备打开就是我。
export default function MyLinkView() {
  const { me, boot, navigate } = useApp();
  const { data, error, reload } = useLoad(api.myLink);
  const [said, setSaid] = useState("");

  const copied = () => copy(data.url).then(() => setSaid("复制好了"), (failure) => setSaid(failure.message));
  const home = () =>
    api.goHome().then(() => {
      navigate("/tree");
      boot.retry();
    }, (failure) => setSaid(failure.message));

  return (
    <main className="mylink">
      <a className="mylink-back" href="#/tree">
        返回
      </a>
      <h1>{me.display_name}</h1>
      {!data && !error && <Loading />}
      {error && !data && <ErrorNote error={error} onRetry={error.status === 403 ? undefined : reload} />}
      {data?.url && <QrCode text={data.url} label="我的链接的二维码" className="mylink-code" />}
      {data?.url && <p>拿到链接的人就能进你的岛</p>}
      {data && !data.url && <p>还没开放。连上 Wi-Fi，用 python3 run.py --lan 启动</p>}
      <div className="mylink-row">
        {data?.url && <Button variant="primary" onClick={copied}>复制链接</Button>}
        {data?.borrowed && <Button onClick={home}>换回这台电脑的主人</Button>}
      </div>
      <p aria-live="polite">{said}</p>
    </main>
  );
}
