import { useEffect, useRef, useState } from "react";
import { FEATURES } from "./features.js";
import { useForm } from "./forms/index.js";
import { useApp } from "./lib/app.jsx";
import { holdFocus, requestTitleFocus } from "./lib/focus.js";
import { setScroll } from "./lib/mood.js";
import { Slot } from "./lib/parts.jsx";
import { parseHash, toHash } from "./lib/router.js";
import { useTheme } from "./themes/index.jsx";
import { Button, ErrorBoundary, ErrorNote, Loading, useOwnLook } from "./ui/index.js";

const ROUTES = Object.assign({}, ...FEATURES.map((feature) => feature.routes));
const HOME = Object.keys(ROUTES)[0];

function currentRoute() {
  const route = parseHash(window.location.hash, ROUTES);
  if (route) return route;
  // replaceState 不留历史记录，按返回键不会又回到无效地址。
  window.history.replaceState(null, "", toHash(HOME));
  return parseHash(toHash(HOME), ROUTES);
}

function useRoute() {
  const [route, setRoute] = useState(currentRoute);
  useEffect(() => {
    const onChange = () => {
      requestTitleFocus();
      setRoute(currentRoute());
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

// 两团相遇的光：「憾」字里的两颗心，一颗是自己，一颗是懂你的人。
function BrandMark() {
  return (
    <svg className="app-mark" viewBox="0 0 44 28" aria-hidden="true">
      <circle cx="15" cy="14" r="13" />
      <circle cx="29" cy="14" r="13" />
      <path d="M22 3.04a13 13 0 0 1 0 21.92a13 13 0 0 1 0-21.92z" />
    </svg>
  );
}

function Header() {
  return (
    <header className="app-header">
      <a className="app-brand" href={toHash(HOME)}>
        <BrandMark />
        <span className="app-brand-name">inflow</span>
      </a>
    </header>
  );
}

function Toasts({ children }) {
  const { toasts, dismiss } = useApp();
  return (
    <div className="app-toasts" role="status">
      {children}
      {toasts.map(({ id, text, tone }) => (
        <div key={id} className={`app-toast app-toast-${tone}`}>
          <span>{text}</span>
          <Button onClick={() => dismiss(id)} aria-label="关闭提示">
            关闭
          </Button>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const route = useRoute();
  const { boot, me, rest, setRest } = useApp();
  useOwnLook(me);
  const { Backdrop } = useTheme().theme;
  const { form } = useForm();
  const main = useRef(null);
  const first = useRef(true);
  const [deviceOpen, setDeviceOpen] = useState(false);

  // 往下读清单时，让画面退到文字后面。
  useEffect(() => {
    const onScroll = () => setScroll(Math.min(0.85, window.scrollY / (window.innerHeight * 0.7)));
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!boot.joining) document.title = `${route.title ?? form.name} · inflow`;
  }, [route, form, boot.joining]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo(0, 0);
    if (main.current) holdFocus(main.current);
    if (route.name !== HOME) setRest(false);
  }, [route]);

  const View = route.view;
  // 不用加入也能看的整屏页面，自己管身份
  if (route.open) {
    return (
      <div className="app">
        <Backdrop />
        <View key={route.path} {...route.params} />
      </div>
    );
  }

  if (boot.joining) {
    return (
      <div className="app">
        <Backdrop />
        <Slot name="page.join" />
      </div>
    );
  }

  if (boot.ready && route.full) {
    return (
      <div className="app">
        <Backdrop />
        <View {...route.params} />
      </div>
    );
  }

  let content;
  if (boot.ready) {
    content = (
      <ErrorBoundary key={route.path} name="这个页面">
        <View {...route.params} />
      </ErrorBoundary>
    );
  } else {
    content = boot.error ? <ErrorNote error={boot.error} onRetry={boot.retry} /> : <Loading />;
  }

  const resting = rest && route.name === HOME;

  // 有自己输入框的页面不再放一个。
  const canSay = boot.ready && !Object.keys(route.params).length && !route.ownInput;

  return (
    <div className="app" data-device={deviceOpen ? "open" : "closed"} data-say={canSay} data-view={route.name} data-rest={resting}>
      <Backdrop />
      <a
        className="app-skip"
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          main.current.focus();
        }}
      >
        跳到主要内容
      </a>
      <Header />
      <main id="main" ref={main} tabIndex={-1}>
        {content}
      </main>
      {canSay && <Slot key={route.name} name="page.foot" />}
      <p className="app-prototype">
        <a href="#/about">本地原型：设备和演示人物都是模拟的</a>
      </p>
      {boot.ready && <Slot name="page.corner" route={route} open={deviceOpen} setOpen={setDeviceOpen} />}
      <Toasts>{boot.ready && <Slot name="page.toast" path={route.path} quiet={resting} />}</Toasts>
    </div>
  );
}
