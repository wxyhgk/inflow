import { useEffect, useState } from "react";
import { useApp } from "../lib/app.jsx";
import { api } from "./api.js";
import { canTalk } from "./call.js";
import { Orb } from "./Orb.jsx";
import Room from "./Room.jsx";
import "./live.css";

// 没有密钥、还没加入、或浏览器不给麦克风时，什么也不显示。
export default function LiveLink() {
  const { setRest } = useApp();
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let gone = false;
    if (canTalk()) api.ready().then((yes) => gone || setReady(yes), () => {});
    return () => {
      gone = true;
    };
  }, []);

  if (!ready) return null;
  // 聊的时候界面退场，只剩岛和圆球，记下的事就在后面长出来
  const show = (next) => {
    setOpen(next);
    setRest(next);
  };
  return (
    <>
      <button type="button" className="live-link" onClick={() => show(true)}>
        <Orb />
        聊聊
      </button>
      {open && <Room onClose={() => show(false)} />}
    </>
  );
}
