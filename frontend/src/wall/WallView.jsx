import { useEffect, useMemo, useState } from "react";
import { Button, ErrorNote } from "../ui/index.js";
import { api } from "./api.js";
import { Arrange } from "./Arrange.jsx";
import { Code } from "./Code.jsx";
import { Door } from "./Door.jsx";
import { Map } from "./Map.jsx";
import { putOnShelf } from "./shelf.js";
import { showOf, SHOWS } from "./shows/index.js";
import { Sign } from "./Signs.jsx";
import { Stage } from "./Stage.jsx";
import { useWall } from "./useWall.js";
import "./wall.css";

const SEEDLING = [{ id: null, icon: "sprout" }]; // 一件都还没做成，也有一座小房子可以点
const AGAIN = 5000; // 演示演完停多久再来一遍
const HOWTO = 9000; // 怎么摆，说这么久
const REACH = 13; // 点偏多少毫米以内还算点到

// 自己能带的几件，只有自己这块屏知道
function useOwn(session) {
  const [own, setOwn] = useState([]);
  useEffect(() => {
    if (!session) return undefined;
    let live = true;
    const show = (things) => live && setOwn(things.length ? things : SEEDLING);
    api.myThings(session.code, session.id).then(({ things }) => show(things), () => show([]));
    return () => (live = false);
  }, [session]);
  return own;
}

// 演完了没有；演完把别人留下的收好
function useDone({ show, wall, world, seat, time, clock, demo }) {
  const [done, setDone] = useState(null);
  const playing = show.together && !wall.arranging;
  useEffect(() => {
    if (!playing || seat < 0) return undefined;
    const timer = setTimeout(() => {
      if (!demo) putOnShelf(`${wall.code} ${show.id}`, show.kept(world, seat));
      setDone(wall.epoch);
    }, Math.max(0, wall.epoch + world.rest * 1000 - time()));
    return () => clearTimeout(timer);
  }, [playing, wall.epoch, world, seat, clock]);
  return playing && done === wall.epoch;
}

// 演示里的人没用过：告诉他自己是几号、怎么摆。来了人或换了位置就再说一次
function useHowTo(wall, seat, demo) {
  const many = wall.devices.length;
  const [told, setTold] = useState(null);
  const now = `${many} ${seat}`;
  useEffect(() => {
    const timer = setTimeout(() => setTold(now), HOWTO);
    return () => clearTimeout(timer);
  }, [now]);
  if (!demo || seat < 0 || window.top !== window) return null; // 嵌在公开网页里的几台已经摆好了
  if (many === 1) return "再来一台手机";
  return told === now || wall.devices.some((d) => d.row !== wall.devices[0].row) ? null : `你是 ${seat + 1} 号，从左到右挨着放`;
}

function Picker({ wall, act }) {
  return (
    <div className="wall-pick" role="group" aria-label="一起玩什么">
      {SHOWS.map(({ id, name }) => (
        <Button key={id} aria-pressed={id === wall.show} onClick={() => id !== wall.show && act(api.chooseShow(wall.code, id))}>
          <Sign id={id} />
          {name}
        </Button>
      ))}
    </div>
  );
}

function Wall({ session, wall, act, leave, time, clock, fresh, demo }) {
  const { id } = session;
  const show = showOf(wall.show);
  const seat = wall.devices.findIndex((d) => d.id === id);
  const me = wall.devices[seat];
  const world = useMemo(() => show.world(wall), [show, wall]);
  const own = useOwn(session);
  const [chosen, setChosen] = useState(null);
  const [adjusting, setAdjusting] = useState(false);
  const [mapping, setMapping] = useState(fresh && wall.devices.length > 1); // 刚进来：先说自己在哪一边
  const done = useDone({ show, wall, world, seat, time, clock, demo });
  // 演示的一直循环，由开屏的那块说重来
  const lead = demo && done && wall.host === id;
  useEffect(() => {
    if (!lead) return undefined;
    const timer = setTimeout(() => act(api.arrangeWall(wall.code, false)), AGAIN);
    return () => clearTimeout(timer);
  }, [lead, wall.epoch]);
  useEffect(() => setAdjusting(false), [wall.show, wall.arranging]);

  // 刷新过就按类别找回刚才点的那座
  const mine = own.findIndex((one) => one.id === chosen && one.icon === me.thing);
  const picked = me.thing ? (mine >= 0 ? mine : own.findIndex((one) => one.icon === me.thing)) : -1;
  const calling = show.together && wall.arranging;
  const howTo = useHowTo(wall, seat, demo);

  function tap({ x, y }) {
    setMapping(false);
    if (!show.together) return act(api.rippleWall(wall.code, Math.max(0, x)));
    // 演起来才进来的先带着小苗，也可以换成自己的
    const late = !calling && me.thing === "sprout" && own[0]?.id;
    if ((!calling && !late) || !own.length) return undefined;
    const far = world.seats[seat].homes.slice(0, own.length).map((home) => Math.hypot(home.x - x, home.y - 6 - y));
    const n = far.indexOf(Math.min(...far));
    // 第一次点哪儿都算最近的那座；点过以后要点准了才换，再点同一座就收回
    if (me.called && far[n] > REACH * world.size) return undefined;
    if (calling && me.called && n === picked) return act(api.takeBack(wall.code, id));
    setChosen(own[n].id);
    return act(api.bringThing(wall.code, id, own[n].id));
  }

  const host = wall.devices.find((d) => d.id === wall.host)?.who === me.who; // 开屏的人用哪一块都能换
  const free = wall.arranging || done; // 正在演的时候不放换玩法的按钮
  const panel = adjusting || (!show.together && wall.arranging);
  return (
    <main className="wall" data-arranging={wall.arranging} data-show={show.id} data-done={done}>
      <Stage
        show={show} wall={wall} world={world} seat={seat} time={time} clock={clock} own={own} picked={picked} onTap={tap}
        onFlick={(by) => show.id === "table" && !wall.arranging && act(api.spinTable(wall.code, by))}
      />
      <div className="wall-top">
        {wall.devices.length > 1 && <Map wall={wall} id={id} act={act} open={mapping} setOpen={setMapping} />}
        {howTo && !panel && !mapping && <p className="wall-seat" aria-live="polite">{howTo}</p>}
        {!demo && calling && !panel && !me.called && (
          <p className="wall-seat" aria-live="polite">{wall.ordered || mapping ? "点一座楼" : "从左到右，点一座楼"}</p>
        )}
      </div>
      {(demo ? wall.devices.length === 1 : calling) && !panel && !mapping && <Code code={wall.code} demo={demo} />}
      {demo && !panel && <p className="wall-name">演示人物 · {session.name}</p>}
      {panel && (
        <Arrange key={wall.show} wall={wall} id={id} act={act} leave={leave} demo={demo} onClose={adjusting ? () => setAdjusting(false) : undefined} />
      )}
      {!panel && !mapping && <Button className="wall-again" onClick={() => setAdjusting(true)}>调整</Button>}
      {(demo ? host && panel : done || (host && (free || panel))) && (
        <div className="wall-foot">
          {done && !panel && (
            <div className="wall-row">
              <Button onClick={leave}>离开</Button>
              {host && <Button variant="primary" onClick={() => act(api.arrangeWall(wall.code, false))}>重播</Button>}
            </div>
          )}
          {host && <Picker wall={wall} act={act} />}
        </div>
      )}
    </main>
  );
}

export default function WallView({ code, demo }) {
  const { session, wall, error, setError, enter, leave, time, clock, fresh } = useWall(demo);
  const act = (promise) => promise.catch(setError);

  useEffect(() => {
    document.title = "拼屏 · inflow";
    return leave; // 从页面里走开就让出位置；刷新不会走到这里
  }, [leave]);

  // 演示链接：打开就进去，不用点
  useEffect(() => {
    if (demo && !session) enter();
  }, []);

  // 扫码来的：地址里带着四位数，直接进去。进过了就把数字去掉，离开后不会又被拉回来
  useEffect(() => {
    if (!code) return;
    history.replaceState(null, "", "#/wall");
    if (session?.code !== String(code)) enter(String(code));
  }, [code]);

  // 尽量不让屏幕熄灭；局域网的 http 页面里浏览器不给这个能力，只能靠系统设置。
  useEffect(() => {
    if (!session) return undefined;
    let lock = null;
    navigator.wakeLock?.request("screen").then((got) => (lock = got), () => {});
    return () => lock?.release();
  }, [session]);

  const inside = session && wall?.devices.some((d) => d.id === session.id);
  if (!inside && demo) return error && <div className="wall-error"><ErrorNote error={error} onRetry={() => enter()} /></div>;
  if (!inside) return <Door enter={enter} error={error} />;
  return (
    <>
      <Wall key={session.id} session={session} wall={wall} act={act} leave={demo ? () => (window.location.hash = "#/shows") : leave} time={time} clock={clock} fresh={fresh} demo={demo} />
      {error && <div className="wall-error"><ErrorNote error={error} onRetry={() => setError(null)} /></div>}
    </>
  );
}
