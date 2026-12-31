import { useEffect, useState } from "react";
import { Back, Button, QrCode } from "../ui/index.js";
import { showUrl, siteOf, useBase } from "./Code.jsx";
import { Sign } from "./Signs.jsx";
import "./wall.css";

export const DEMOS = [
  { id: "couple", name: "情侣", sign: "heart" },
  { id: "family", name: "家人", sign: "table" },
  { id: "friends", name: "朋友", sign: "ring" },
  { id: "five", name: "五子棋", sign: "five" },
  { id: "rogue", name: "一起闯", sign: "rogue" },
];

// 局域网的 http 页面里没有剪贴板接口，用老办法
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const box = document.body.appendChild(Object.assign(document.createElement("textarea"), { value: text }));
    box.select();
    document.execCommand("copy");
    box.remove();
  }
}

// 三个现成的演示：扫一下就领到一个人，两台都打开就拼在一起。
export default function ShowsView() {
  const base = useBase();
  const [copied, setCopied] = useState(null);
  useEffect(() => {
    document.title = "演示 · inflow";
  }, []);
  return (
    <main className="shows">
      <Back corner href="#/tree">主页</Back>
      {DEMOS.map(({ id, name, sign }) => {
        const url = showUrl(base ?? siteOf(location), id);
        return (
          <section key={id} className="shows-one" aria-label={name}>
            <h2><Sign id={sign} />{name}</h2>
            <div className="shows-code">
              <QrCode text={url} label={`二维码：${url}`} />
            </div>
            <Button variant="primary" href={`#/show/${id}`} aria-label={`打开${name}`}>打开</Button>
            <Button
              onClick={() => {
                copy(url);
                setCopied(id);
              }}
            >
              {copied === id ? "已复制" : "复制链接"}
            </Button>
          </section>
        );
      })}
    </main>
  );
}
