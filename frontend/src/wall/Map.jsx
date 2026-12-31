import { useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { TINTS } from "./clay/colors.js";
import { landing, picture, SAY } from "./place.js";

const SMALL = { w: 96, h: 40 };
const PAD = 12;
const DRAG = 6; // 挪了多少像素才算拖
const HOLD = 700; // 松手后等服务回话，最多等多久

const big = () => ({ w: Math.min(340, window.innerWidth - 48), h: Math.min(220, window.innerHeight * 0.34) });

// 几块屏现在怎么摆，自己是第几块。点开以后，把任意一块拖到别的屏旁边，或者点一个空位把自己放过去。
export function Map({ wall, id, act, open, setOpen }) {
  const [held, setHeld] = useState(null); // {id, x, y, moved}：手里拿着的那块，中心在哪儿
  const top = useRef(null);
  const { devices } = wall;
  const box = open ? big() : SMALL;
  const { blocks, spots } = picture(devices, box, open ? (held?.id ?? id) : null);
  const aim = held?.moved && !held.dropped ? landing(spots, held) : null;
  const shape = devices.map((d) => `${d.id}${d.col},${d.row}`).join();
  useEffect(() => setHeld((now) => (now?.dropped ? null : now)), [shape]);
  useEffect(() => {
    if (!held?.dropped) return undefined;
    const timer = setTimeout(() => setHeld(null), HOLD);
    return () => clearTimeout(timer);
  }, [held]);

  const put = (one, { to, side }) => act(api.placeScreen(wall.code, one, to, side));
  const spot = (e) => {
    const full = open ? box : big(); // 刚点下去图还在变大，按变大以后的样子算
    return { x: e.clientX - window.innerWidth / 2 + full.w / 2, y: e.clientY - top.current.getBoundingClientRect().top - PAD };
  };

  return (
    <div
      ref={top} className="wall-map" data-open={open} role="group" aria-label="几块屏怎么摆"
      style={{ width: box.w + PAD * 2, height: box.h + PAD * 2 }}
      onPointerMove={(e) => {
        if (!held || held.dropped) return;
        const now = spot(e);
        const moved = held.moved || Math.hypot(e.clientX - held.from[0], e.clientY - held.from[1]) > DRAG;
        if (moved && !open) setOpen(true);
        setHeld({ ...held, ...now, moved });
      }}
      onPointerUp={() => {
        if (!held || held.dropped) return;
        if (!held.moved) {
          setHeld(null);
          return setOpen(!open);
        }
        const to = landing(spots, held);
        if (to) put(held.id, to);
        return setHeld(to ? { ...held, x: to.x + to.w / 2, y: to.y + to.h / 2, dropped: true } : null);
      }}
      onPointerCancel={() => setHeld(null)}
    >
      {open && spots.map((s) => (
        <button
          key={`${s.to}${s.side}`} type="button" className="wall-spot" data-taken={s.taken} data-aim={aim === s}
          aria-label={devices.length === 2 ? SAY[s.side] : `第 ${devices.findIndex((d) => d.id === s.to) + 1} 块的${SAY[s.side]}`}
          style={{ left: PAD + s.x, top: PAD + s.y, width: s.w, height: s.h }}
          onClick={() => {
            put(id, s);
            setOpen(false);
          }}
        >
          {devices.length === 2 && !s.taken && SAY[s.side].slice(0, 1)}
        </button>
      ))}
      {blocks.map((b, i) => {
        const mine = b.id === id;
        const lifted = held?.id === b.id && held.moved;
        const [x, y] = lifted ? [held.x - b.w / 2, held.y - b.h / 2] : [b.x, b.y];
        return (
          <button
            key={b.id} type="button" className="wall-block" data-mine={mine} data-lifted={lifted && !held.dropped}
            aria-label={`第 ${i + 1} 块，${devices[i].name}${mine ? "，这一块" : ""}`}
            style={{ translate: `${PAD + x}px ${PAD + y}px`, width: b.w, height: b.h, background: TINTS[devices[i].tint % TINTS.length] }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setHeld({ id: b.id, ...spot(e), from: [e.clientX, e.clientY], moved: false });
            }}
            onClick={(e) => e.detail === 0 && setOpen(!open)} // 键盘
          >
            {i + 1}
          </button>
        );
      })}
    </div>
  );
}
