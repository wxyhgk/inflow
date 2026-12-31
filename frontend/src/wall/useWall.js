import { useCallback, useEffect, useRef, useState } from "react";
import { api, eventsOf, through } from "./api.js";
import { local, measure } from "./clock.js";
import { startSensors } from "./sensors/index.js";

const KEPT = "lifelist.wall";
const LEFT = "lifelist.wall.left"; // 刚才自己离开的那一面：不再自动拉回去，再进去时回到原来的位置
const AGAIN = 1200;

// 按常见设备猜一个像素有多大；猜不准可以在屏幕上调。
export function guessScreen({ ua, touch, width, height }) {
  const [name, mm] =
    /iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1) ? ["iPad", 0.193]
    : /iPhone/.test(ua) ? ["iPhone", 0.16]
    : /Android/.test(ua) ? ["手机", 0.16]
    : /Macintosh/.test(ua) ? ["Mac", 0.2]
    : ["电脑", 0.25];
  return { name, mm, width, height };
}

const size = () => ({ width: window.innerWidth, height: window.innerHeight });
const screenNow = () => guessScreen({ ua: navigator.userAgent, touch: navigator.maxTouchPoints, ...size() });
const read = (name) => JSON.parse(sessionStorage.getItem(name) ?? "null");
export const lastLeft = () => read(LEFT);

// demo：从演示链接进来的，是哪一个。演示的进度和自己的拼屏分开记。
export function useWall(demo) {
  const name = demo ? `${KEPT}.${demo}` : KEPT;
  const [session, setSession] = useState(() => read(name));
  const keep = (next) => (next ? sessionStorage.setItem(name, JSON.stringify(next)) : sessionStorage.removeItem(name));
  const kept = () => read(name);
  through(session?.key);
  const [wall, setWall] = useState(null);
  const [error, setError] = useState(null);
  const offset = useRef(0);
  const [clock, setClock] = useState(0); // 表拨动了多少，画面据此再画一次
  const latest = useRef(null);
  latest.current = wall;
  const sensing = useRef(null);

  const [fresh, setFresh] = useState(false); // 刚进来，还没说自己在哪一边
  const [turn, setTurn] = useState(0); // 重新连上几次了
  const busy = useRef(false);

  // was：断线前是哪一块，回到原来的位置
  const enter = useCallback(async (code, show, was) => {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    const left = demo ? null : lastLeft();
    was ??= left && left.code === code ? left.id : undefined;
    try {
      const before = kept();
      const made = demo
        ? await api.enterShow(demo, { ...screenNow(), key: before?.key, was: was ?? before?.id })
        : code ? await api.joinWall(code, screenNow(), was) : await api.createWall(screenNow(), show);
      const next = { code: made.wall.code, id: made.device_id, key: made.key, name: made.name, real: made.real };
      through(next.key);
      keep(next);
      if (!demo) sessionStorage.removeItem(LEFT);
      setFresh(!demo && made.device_id !== was);
      setWall(made.wall);
      setSession(next);
    } catch (failure) {
      // 网还没好：位置还给留着，过一会儿再试
      if (was && !failure.status && kept()) {
        setTimeout(() => setTurn((n) => n + 1), AGAIN);
        return;
      }
      keep(null);
      setSession(null);
      setWall(null);
      setError(failure);
    } finally {
      busy.current = false;
    }
  }, []);

  const leave = useCallback(() => {
    const now = kept();
    keep(null);
    setSession(null);
    setWall(null);
    if (now && !demo) sessionStorage.setItem(LEFT, JSON.stringify(now));
    if (now) api.leaveWall(now.code, now.id).catch(() => {}); // 没送到也会在断线后自动让位
    through(null);
  }, []);

  useEffect(() => {
    if (!session) return undefined;
    const { code, id } = session;
    const events = new EventSource(eventsOf(code, id));
    events.addEventListener("wall", (e) => setWall(JSON.parse(e.data)));
    events.addEventListener("signal", (e) => {
      const { from, data } = JSON.parse(e.data);
      sensing.current?.hear(from, data);
    });
    // 服务不认得了，就用同一个四位数和原来的编号重新进来。
    // 刷新页面时浏览器也会报一次断开：等一下再说，免得临走前多占一个位置。
    let back = 0;
    events.onerror = () => {
      clearTimeout(back);
      if (events.readyState === EventSource.CLOSED) back = setTimeout(enter, 500, code, undefined, id);
    };
    // 锁屏、切走再回来，浏览器常常以为还连着：回来就重新连一次，位置还在
    let since = 0;
    const seen = () => {
      if (document.hidden) since = Date.now();
      else if (since && Date.now() - since > AGAIN) setTurn((n) => n + 1);
    };
    const online = () => setTurn((n) => n + 1);
    const shown = (e) => e.persisted && online();
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("online", online);
    window.addEventListener("pageshow", shown);

    const sync = () => measure(api.wallClock).then((found) => {
      offset.current = found;
      setClock(Math.round(found / 20));
    }, () => {});
    sync();
    const again = setInterval(sync, 30000);

    let timer = 0;
    const fit = () => {
      clearTimeout(timer);
      timer = setTimeout(() => api.adjustScreen(code, id, size()).catch(() => {}), 200);
    };
    fit(); // 刷新后窗口可能已经不是原来的大小
    window.addEventListener("resize", fit);
    return () => {
      events.close();
      clearTimeout(back);
      clearInterval(again);
      clearTimeout(timer);
      window.removeEventListener("resize", fit);
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("online", online);
      window.removeEventListener("pageshow", shown);
    };
  }, [session, enter, turn]);

  const time = useCallback(() => local() + offset.current, []);

  const arranging = Boolean(wall?.arranging);
  useEffect(() => {
    if (!session || !arranging) return undefined;
    const { code, id } = session;
    const quietly = (sent) => sent.catch(() => {}); // 感应没报上去还可以手动排
    sensing.current = startSensors({
      me: id,
      devices: () => latest.current?.devices ?? [],
      time,
      say: (data) => quietly(api.signalWall(code, id, data)),
      found: (place) => quietly(api.senseScreen(code, id, place)),
    });
    return () => {
      sensing.current.stop();
      sensing.current = null;
    };
  }, [session, arranging, time]);

  return { session, wall, error, setError, enter, leave, time, clock, fresh };
}
