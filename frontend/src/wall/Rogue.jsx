import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "../ui/index.js";
import { api } from "./api.js";
import { TINTS } from "./clay/colors.js";
import { screens, seatOf } from "./shows/rogue.js";

const AGAIN = 210; // 按住不放，隔多久再走一步
const HINT = 7000;
const [DEAD, REACH] = [12, 38]; // 摇杆：推多少像素才算推，最多推多远
const KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
// 本领：叫什么、有什么用
const PERKS = {
  atk: ["用力", "打得更疼"],
  hp: ["扛住", "多两颗心"],
  medic: ["照顾人", "每下一层多回两颗心"],
  leech: ["越战越勇", "打倒两个，回一颗心"],
  sweep: ["转个圈", "一下打到四周"],
  far: ["隔空打", "隔三格也能打"],
  swift: ["快跑", "走两步，它们才动一步"],
  shield: ["护着自己", "每一层挡一下"],
};

// 铺新一层由开屏的那块说有哪些格子；返回「往哪边走一步」。电脑上也能用方向键
export function useRogue({ wall, world, id, game }) {
  const now = useRef(null);
  now.current = { wall, world };
  const step = useCallback((right, up) => api.stepRogue(now.current.wall.code, id, { right, up }).catch(() => {}), [id]); // 这一步没送到，下一步接着走

  const laying = game?.phase === "map" && wall.host === id;
  useEffect(() => {
    if (!laying) return undefined;
    const lay = () => api.layRogue(wall.code, screens(now.current.world, now.current.wall.devices)).catch(() => {});
    lay();
    const again = setInterval(lay, 1500);
    return () => clearInterval(again);
  }, [laying, game?.floor, wall.epoch]);

  const on = Boolean(game);
  useEffect(() => {
    if (!on) return undefined;
    const press = (e) => {
      if (!KEYS[e.key]) return;
      e.preventDefault();
      step(...KEYS[e.key]);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [on, step]);
  return step;
}

// 摇杆：推哪边，自己的小人就往哪边走，不管他在谁的屏上；推住就一直走
export function Stick({ step, tint }) {
  const box = useRef(null);
  const way = useRef(null);
  const timer = useRef(0);
  const [knob, setKnob] = useState(null);
  const stop = () => {
    clearInterval(timer.current);
    way.current = null;
    setKnob(null);
  };
  useEffect(() => () => clearInterval(timer.current), []);
  const push = (e) => {
    const { left, top, width, height } = box.current.getBoundingClientRect();
    const [x, y] = [e.clientX - left - width / 2, e.clientY - top - height / 2];
    const far = Math.hypot(x, y);
    const k = Math.min(1, REACH / (far || 1));
    setKnob([x * k, y * k]);
    if (far < DEAD) {
      clearInterval(timer.current);
      way.current = null;
      return;
    }
    const next = Math.abs(x) >= Math.abs(y) ? [Math.sign(x), 0] : [0, -Math.sign(y)];
    if (String(next) === String(way.current)) return;
    way.current = next;
    clearInterval(timer.current);
    step(...next);
    timer.current = setInterval(() => step(...next), AGAIN);
  };
  return (
    <div
      ref={box} className="rogue-stick" role="group" aria-label="摇杆，推哪边走哪边" data-held={Boolean(knob)} style={{ color: TINTS[tint % TINTS.length] }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        push(e);
      }}
      onPointerMove={(e) => knob && push(e)} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onContextMenu={(e) => e.preventDefault()}
    >
      <i /><i /><i /><i />
      <b style={{ translate: knob ? `${knob[0]}px ${knob[1]}px` : undefined }} />
    </div>
  );
}

export function RogueHud({ wall, world, id, seat, game, act }) {
  const hero = game.heroes.find((h) => h.id === id);
  const [fresh, setFresh] = useState(true);
  useEffect(() => {
    setFresh(true);
    const timer = setTimeout(() => setFresh(false), HINT);
    return () => clearTimeout(timer);
  }, [wall.epoch]);
  if (!hero) return null;
  const { over, phase, floor } = game;
  const there = seatOf(world, hero);
  const away = phase === "play" && !hero.down && there >= 0 && there !== seat;
  const text = over ? (over.won ? "一起闯过来了" : `走到第 ${floor} 层`) : hero.down ? "等同伴来拉你" : null;
  return (
    <>
      <div className="wall-seat rogue-bar" data-won={Boolean(over)} aria-live="polite">
        {text ?? (
          <>
            第 {floor} 层
            <span className="rogue-hearts" role="img" aria-label={`${hero.hp} 颗心，最多 ${hero.max}`}>
              {Array.from({ length: hero.max }, (_, i) => <i key={i} data-full={i < hero.hp} />)}
            </span>
          </>
        )}
      </div>
      {away && <p className="wall-seat rogue-hint">你在 {there + 1} 号屏上</p>}
      {!away && fresh && floor === 1 && phase === "play" && !over && (
        <p className="wall-seat rogue-hint">推摇杆走，你会{PERKS[hero.perks[0]][0]}</p>
      )}
      {phase === "pick" && (
        <section className="rogue-pick" aria-label="选一样本领">
          {hero.offer ? (
            <>
              <h2>选一样</h2>
              {hero.offer.map((perk) => (
                <Button key={perk} className="rogue-perk" onClick={() => act(api.pickRogue(wall.code, id, perk))}>
                  <strong>{PERKS[perk][0]}</strong>
                  {PERKS[perk][1]}
                </Button>
              ))}
            </>
          ) : (
            <h2>等其他人选好</h2>
          )}
        </section>
      )}
    </>
  );
}
