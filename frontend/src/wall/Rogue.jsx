import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "../ui/index.js";
import { api } from "./api.js";
import { screens, toward } from "./shows/rogue.js";

const AGAIN = 210; // 按住不放，隔多久再走一步
const HINT = 7000;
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

// 点哪儿往哪儿走一步，按住就一直走；电脑上也能用方向键。铺新一层由开屏的那块说有哪些格子
export function useRogue({ wall, world, id, game }) {
  const now = useRef(null);
  now.current = { wall, world, game };
  const aim = useRef(null);
  const timer = useRef(0);
  const send = useCallback((way) => api.stepRogue(now.current.wall.code, id, way).catch(() => {}), [id]); // 这一步没送到，下一步接着走
  const go = useCallback((first) => {
    const { world, game } = now.current;
    const hero = game?.heroes.find((h) => h.id === id);
    if (!hero || !aim.current) return;
    const way = toward(world, hero, aim.current);
    if (first || way.right || way.up) send(way);
  }, [id, send]);
  const lift = useCallback(() => {
    aim.current = null;
    clearInterval(timer.current);
  }, []);
  useEffect(() => lift, [lift]);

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
      const way = KEYS[e.key];
      if (!way) return;
      e.preventDefault();
      send({ right: way[0], up: way[1] });
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [on, send]);

  return {
    press(at) {
      lift();
      aim.current = at;
      go(true);
      timer.current = setInterval(go, AGAIN);
    },
    drag: (at) => aim.current && (aim.current = at),
    lift,
  };
}

export function RogueHud({ wall, id, game, act }) {
  const hero = game.heroes.find((h) => h.id === id);
  const [fresh, setFresh] = useState(true);
  useEffect(() => {
    setFresh(true);
    const timer = setTimeout(() => setFresh(false), HINT);
    return () => clearTimeout(timer);
  }, [wall.epoch]);
  if (!hero) return null;
  const { over, phase, floor } = game;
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
      {fresh && floor === 1 && phase === "play" && !over && (
        <p className="wall-seat rogue-hint">点哪儿走哪儿，你会{PERKS[hero.perks[0]][0]}</p>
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
