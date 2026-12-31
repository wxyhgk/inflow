import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "../forms/index.js";
import { iconImage } from "../icons/art.js";
import { useApp } from "../lib/app.jsx";
import { skyNow } from "../lib/sky.js";
import { isStill } from "../motion/index.js";
import { Stage } from "../stage/stage.js";
import { useTheme } from "../themes/index.jsx";
import { Avatar } from "../ui/index.js";
import { badges } from "./badge.js";
import { everyone, shown } from "./bonds.js";

// 这一块只看不拖，免得挡住页面滚动
const HANDS_OFF = { addEventListener() {}, removeEventListener() {} };
const nothing = () => {};

// 两个人或一家人的事放在同一个画面里，用自己选的那种形式画。children 是画面上的字。
export function Picture({ bond, children }) {
  const { me } = useApp();
  const { theme } = useTheme();
  const { form } = useForm();
  const canvas = useRef(null);
  const words = useRef(null);
  const legend = useRef(null);
  const stage = useRef(null);
  const [people] = useState(() => new Map());
  const [near, setNear] = useState(null);
  const quiet = bond.state === "memory";
  const items = useMemo(() => shown(bond), [bond]);
  const users = everyone(bond, me).filter((user) => items.some((i) => i.by === user.id));

  useEffect(() => {
    const next = new (form.Stage ?? Stage)(canvas.current, {
      look: { ...theme.tree, layers: [...theme.tree.layers, badges(people)] },
      form,
      loadImage: (key) => iconImage(key, theme),
      pulse: nothing,
      onDone: nothing,
      still: quiet || isStill(),
      seed: bond.id,
      surface: HANDS_OFF,
      ...skyNow(theme.hour),
    });
    next.resting = true; // 这里不说话，那团光不出来
    next.away = 1;
    stage.current = next;
    const fit = () => {
      const box = canvas.current.getBoundingClientRect();
      const taken = words.current.getBoundingClientRect();
      next.resize();
      next.avoid?.({ right: taken.right - box.left, bottom: taken.bottom - box.top }, { top: box.height });
    };
    fit();
    const watch = new ResizeObserver(fit);
    [canvas, words].forEach(({ current }) => watch.observe(current));
    return () => {
      watch.disconnect();
      next.destroy();
    };
  }, [theme, form, bond.id, quiet]);

  useEffect(() => {
    people.clear();
    for (const face of legend.current.querySelectorAll("[data-person]")) {
      const { backgroundColor, color } = getComputedStyle(face.querySelector(".ui-avatar"));
      people.set(Number(face.dataset.person), { fill: backgroundColor, ink: color, letter: face.textContent.trim().slice(0, 1) });
    }
    stage.current.setItems(items);
  }, [items, theme, form, quiet]);

  function point(event) {
    const box = canvas.current.getBoundingClientRect();
    setNear(stage.current.point(event.clientX - box.left, event.clientY - box.top));
  }
  const owner = near && users.find((user) => user.id === near.item.by);

  return (
    <section className="bonds-picture" data-quiet={quiet}>
      <canvas ref={canvas} aria-hidden="true" onPointerMove={point} onPointerDown={point} onPointerLeave={() => setNear(null)} />
      <div ref={words} className="bonds-words">
        {children}
        <ul ref={legend} className="bonds-legend" aria-label="画面里是谁的事">
          {users.map((user) => (
            <li key={user.id} data-person={user.id}>
              <Avatar user={user} size={26} />
              {user.id === me.id ? "我" : user.display_name}
            </li>
          ))}
        </ul>
      </div>
      {near && (
        <p className="bonds-near" style={{ left: near.x, top: near.y + near.r + 8 }}>
          {near.item.title}
          <span>{owner?.id === me.id ? "我" : owner?.display_name}</span>
        </p>
      )}
    </section>
  );
}
