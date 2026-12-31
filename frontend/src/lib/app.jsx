import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, whenStranger } from "./api.js";
import { toHash } from "./router.js";

const AppContext = createContext(null);

// {meta, me, version, bump, toast, navigate, needLabel, activityLabel, rest, setRest}
// rest：记完以后界面退场，只剩主页的画面。
// toast 的 tone：'info' | 'error'
// 视图只在 meta 和 me 就绪后渲染，可以直接使用，不必判空。
export function useApp() {
  return useContext(AppContext);
}

const navigate = (path) => {
  window.location.hash = toHash(path);
};

export function AppProvider({ children }) {
  const [boot, setBoot] = useState({ meta: null, me: null, error: null });
  const [version, setVersion] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [rest, setRest] = useState(false);
  const nextToast = useRef(1);

  const start = useCallback(async () => {
    setBoot({ meta: null, me: null, error: null });
    try {
      const [meta, me] = await Promise.all([api.meta(), api.me()]);
      setBoot({ meta, me, error: null });
    } catch (error) {
      setBoot({ meta: null, me: null, error });
    }
  }, []);

  useEffect(() => {
    whenStranger((error) => setBoot({ meta: null, me: null, error }));
    start();
  }, [start]);

  const bump = useCallback(() => setVersion((v) => v + 1), []);

  // 别处（例如 AI 通过 MCP，或现场的另一个人）改了数据时，页面自己跟上。断线由浏览器自动重连。
  const myId = boot.me?.id;
  useEffect(() => {
    if (!myId) return undefined;
    const events = new EventSource("/api/events");
    let timer = 0;
    events.addEventListener("change", () => {
      timer ||= setTimeout(() => {
        timer = 0;
        bump();
      }, 150);
    });
    return () => {
      clearTimeout(timer);
      events.close();
    };
  }, [bump, myId]);

  const dismiss = useCallback((id) => setToasts((all) => all.filter((t) => t.id !== id)), []);
  const toast = useCallback(
    (text, tone = "info") => {
      const id = nextToast.current++;
      setToasts([{ id, text, tone }]); // 只留最新一条，免得盖住页面上的按钮
      setTimeout(() => dismiss(id), 6000);
    },
    [dismiss],
  );

  const value = useMemo(() => {
    const labels = (list) => new Map(list?.map(({ key, label }) => [key, label]));
    const needs = labels(boot.meta?.needs);
    const activities = labels(boot.meta?.activities);
    return {
      meta: boot.meta,
      me: boot.me,
      boot: {
        ready: Boolean(boot.meta),
        joining: boot.error?.code === "join_first",
        error: boot.error,
        retry: start,
      },
      version,
      bump,
      toast,
      toasts,
      dismiss,
      navigate,
      rest,
      setRest,
      needLabel: (key) => needs.get(key) ?? key,
      activityLabel: (key) => activities.get(key) ?? key,
    };
  }, [boot, start, version, bump, toast, toasts, dismiss, rest]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

// 首次进入、deps 或 version 变化时读取；fn 每次渲染都可以是新的函数。
// loading 只在还没有可显示的数据时为 true，后台刷新不会让页面闪回加载状态。
// deps 变了就丢弃旧数据（那是另一条内容），version 变了则保留到新数据回来。
export function useLoad(fn, deps = []) {
  const { version } = useApp();
  const key = JSON.stringify(deps);
  const [state, setState] = useState({ key, data: null, error: null, loading: true });
  const latest = useRef(fn);
  latest.current = fn;
  const run = useRef(0);

  const reload = useCallback(async () => {
    const id = ++run.current;
    setState((s) =>
      s.key === key && s.data !== null ? s : { key, data: null, error: null, loading: true },
    );
    try {
      const data = await latest.current();
      if (id === run.current) setState({ key, data, error: null, loading: false });
    } catch (error) {
      if (id === run.current) setState((s) => ({ ...s, error, loading: false }));
    }
  }, [key]);

  useEffect(() => {
    reload();
    return () => {
      run.current++;
    };
  }, [reload, version]);

  const setData = useCallback(
    (next) =>
      setState((s) => ({ ...s, data: typeof next === "function" ? next(s.data) : next })),
    [],
  );

  const current = state.key === key ? state : { data: null, error: null, loading: true };
  return { data: current.data, error: current.error, loading: current.loading, reload, setData };
}
