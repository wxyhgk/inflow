import { useEffect } from "react";
import { FORMS } from "../forms/index.js";
import { Preview } from "../forms/Preview.jsx";
import { useLoad } from "../lib/app.jsx";
import { Avatar, Back, Button, ErrorNote, QrCode } from "../ui/index.js";
import { door } from "./api.js";
import "./door.css";

const EVERY = 5000; // 有没有人进来、换没换 Wi-Fi，几秒看一次

// 四周的小世界，画的是编出来的事，和谁的清单都没有关系
const KINDS = ["hike", "sea", "read", "music", "cook", "love", "city", "run", "camp", "paint", "pet", "train", "swim", "plant", "home", "stars", "ski", "write"];
const THINGS = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, title: "", key: KINDS[(i * 7) % KINDS.length], done: i % 9 !== 5 }));
const WORLDS = [["island", 0], ["planet", 0.25], ["city", 0]].flatMap(([id, spin]) => {
  const form = FORMS.find((one) => one.id === id); // 画不了 3D 的机器上没有，就空着
  return form ? [{ id, form, spin }] : [];
});

// 后台：一块纯色，中间一个二维码，四周几个小世界；有人进来，头像弹出来。
export default function DoorView() {
  const { data, error, reload } = useLoad(door);
  useEffect(() => {
    const timer = setInterval(reload, EVERY);
    return () => clearInterval(timer);
  }, [reload]);

  return (
    <main className="door">
      {WORLDS.map(({ id, form, spin }, i) => (
        <Preview key={id} form={form} items={form.pick(THINGS, 0)} seed={i + 3} hour={11} spin={spin} className={`door-world door-${id}`} />
      ))}
      <Back corner href="#/tree">
        主页
      </Back>
      <div className="door-ties">
        <Button href="#/shows">演示</Button>
        <Button href="#/ties">谁和谁</Button>
      </div>
      <h1>inflow</h1>
      {data?.url && <QrCode className="door-code" text={data.url} label={`二维码：${data.url}`} />}
      {data && <p>{data.url ? data.url.replace("http://", "") : "还没开放。连上 Wi-Fi，用 python3 run.py --lan 启动"}</p>}
      {error && !data && <ErrorNote error={error} onRetry={reload} />}
      {data?.people.length > 0 && (
        <ul aria-label={`进来了 ${data.people.length} 人`}>
          {data.people.map((p) => (
            <li key={p.user.id} data-here={p.here}>
              <Avatar user={p.user} size={44} />
              {p.user.display_name}
              <span>{p.count} 件</span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
