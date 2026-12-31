import { useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { useApp } from "../lib/app.jsx";
import { Button, ErrorNote, Field, SimTag, TextArea } from "../ui/index.js";
import { pulse } from "../lib/mood.js";
import "./device.css";
import { createGestures, keyToAction } from "./gestures.js";
import { presetsFor } from "./presets.js";
import { createEventQueue, isIndependent } from "./queue.js";
import Scene from "./Scene.jsx";

const EMPTY = { title: "StopWatch", body: "正在读取", hint: "", index: 0, count: 0 };
const COVERED = { title: "已遮住", body: "", hint: "抬起查看", index: 0, count: 0 };

const RING_TEXT = {
  listening: "外环黄灯：聆听中，旁边的人也看得到",
  muted: "外环熄灭：已静音，设备不听",
  idle: "外环待机：没有在听",
};

const GESTURES = [
  ["swipe_right", "上一页", "右滑"],
  ["swipe_left", "下一页", "左滑"],
  ["tap", "下一条", "单击"],
  ["double_tap", "进入", "双击"],
];

function TalkForm({ state, onSay, onClose }) {
  const [text, setText] = useState("");
  const input = useRef(null);
  const form = useRef(null);
  const { label, phrases } = presetsFor(state);

  useEffect(() => {
    input.current.focus();
    form.current.scrollIntoView({ block: "nearest" });
  }, []);

  function submit(event) {
    event.preventDefault();
    if (text.trim()) onSay(text.trim());
    else input.current.focus();
  }

  return (
    <form
      ref={form}
      className="sw-talk"
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // 只结束说话，不连带收起窄屏的整个面板。
        event.stopPropagation();
        onClose();
      }}
    >
      <Field label="对设备说" hint="用打字代替说话，没有使用麦克风。">
        <TextArea
          ref={input}
          rows={2}
          maxLength={1000}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            pulse(0.14);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
          }}
        />
      </Field>
      <div className="sw-talk-actions">
        <Button type="submit" variant="primary">
          说完了
        </Button>
        <Button onClick={onClose}>不说了</Button>
      </div>
      <p className="sw-label" id="sw-presets">
        {label}
      </p>
      <ul className="sw-presets" aria-labelledby="sw-presets">
        {phrases.map((phrase) => (
          <li key={phrase}>
            <Button onClick={() => onSay(phrase)}>{phrase}</Button>
          </li>
        ))}
      </ul>
    </form>
  );
}

export default function StopWatch() {
  const { version, bump, navigate } = useApp();
  const [state, setState] = useState(null);
  const [spoken, setSpoken] = useState({ id: 0, text: "" });
  const [failure, setFailure] = useState(null); // {error, kind}
  const [talking, setTalking] = useState(false);
  // 放下后不等服务器答复就先遮住：前面排队的操作可能还会带回私人内容。
  const [covered, setCovered] = useState(false);
  const coveredNow = useRef(false);
  const screen = useRef(null);
  const talkOpener = useRef(null);

  const [queue] = useState(() =>
    createEventQueue({
      send: ({ kind, text }) => (kind === "sync" ? api.device() : api.deviceEvent(kind, text)),
      onResult(result, { kind }) {
        setFailure((now) => (isIndependent(kind) && now?.kind !== kind ? now : null));
        if (kind === "sync") {
          setState(result);
          return;
        }
        setState(result.state);
        if (!coveredNow.current || result.state.shielded) {
          setSpoken((now) => ({ id: now.id + 1, text: result.spoken }));
        }
        if (result.changed) bump();
        if (result.navigate) navigate(result.navigate);
      },
      onError: (error, { kind }) => setFailure({ error, kind }),
    }),
  );

  // 自己 bump 也会走到这里多读一次状态；读取不会再 bump，所以不会循环。
  useEffect(() => queue.push({ kind: "sync" }), [queue, version]);

  const muted = state?.muted ?? false;
  const shielded = covered || (state?.shielded ?? true);
  const listening = talking && !muted;
  const ring = muted ? "muted" : listening ? "listening" : "idle";

  function cover(value) {
    coveredNow.current = value;
    setCovered(value);
  }

  function openTalk() {
    if (muted) {
      setSpoken((now) => ({ id: now.id + 1, text: "设备已静音，请先取消静音。" }));
      return;
    }
    if (!state || talking) return;
    talkOpener.current = document.activeElement;
    setTalking(true);
  }

  function closeTalk() {
    setTalking(false);
    const opener = talkOpener.current;
    (opener?.isConnected && opener !== document.body ? opener : screen.current).focus({ preventScroll: true });
    screen.current.scrollIntoView({ block: "nearest" });
  }

  function say(text) {
    closeTalk();
    queue.push({ kind: "voice", text });
  }

  function act(action) {
    if (action === "talk" || action === "long_press") {
      openTalk();
      return;
    }
    if (action === "raise") cover(false);
    if (action === "lower") {
      cover(true);
      setSpoken((now) => ({ ...now, text: "" }));
    }
    if (action === "mute") setTalking(false);
    queue.push({ kind: action });
  }

  // 识别器只建一次，回调始终指向最近一次渲染的 act。
  const latestAct = useRef(act);
  latestAct.current = act;
  const [gestures] = useState(() => createGestures({ onGesture: (kind) => latestAct.current(kind) }));
  useEffect(() => () => gestures.dispose(), [gestures]);

  const view = !state ? EMPTY : covered && !state.shielded ? COVERED : state.screen;

  const titleSize = /^\d\d:\d\d$/.test(view.title) ? "time" : view.title.length > 7 ? "small" : undefined;

  return (
    <div className="sw-root">
      <div className="sw-head">
        <h2>StopWatch</h2>
        <SimTag>网页模拟</SimTag>
      </div>

      <Scene ring={ring} shielded={shielded}>
        <div
          ref={screen}
          className="sw-screen"
          data-shielded={shielded}
          role="group"
          aria-label="圆屏"
          aria-describedby="sw-keys"
          tabIndex={0}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            gestures.down(event.clientX, event.clientY);
          }}
          onPointerMove={(event) => event.isPrimary && gestures.move(event.clientX, event.clientY)}
          onPointerUp={(event) => event.isPrimary && gestures.up(event.clientX, event.clientY)}
          onPointerCancel={() => gestures.cancel()}
          onContextMenu={(event) => event.preventDefault()}
          onKeyDown={(event) => {
            const action = keyToAction(event);
            if (!action) return;
            event.preventDefault();
            act(action);
          }}
        >
          {view.count > 0 && (
            <span className="sw-count">
              {view.index + 1}/{view.count}
            </span>
          )}
          <div className="sw-content">
            <p className="sw-title" data-size={titleSize}>
              {view.title}
            </p>
            {view.body && (
              <p className="sw-body" data-size={view.body.length > 16 ? "small" : undefined}>
                {view.body}
              </p>
            )}
          </div>
          <p className="sw-hint">
            {view.hint.split(" ").map((part) => (
              <span key={part}>{part}</span>
            ))}
          </p>
        </div>
      </Scene>

      <p className="sw-ring-text" data-ring={ring}>
        <span aria-hidden="true" />
        {RING_TEXT[ring]}
      </p>

      {failure && <ErrorNote error={failure.error} onRetry={() => queue.retry()} />}

      <div className="sw-main-actions">
        <Button
          variant={shielded ? "primary" : "quiet"}
          disabled={!state}
          onClick={() => act(shielded ? "raise" : "lower")}
        >
          {shielded ? "抬起看" : "放下遮住"}
        </Button>
        <Button
          disabled={!state || muted}
          aria-expanded={listening}
          onClick={() => (talking ? closeTalk() : openTalk())}
        >
          说话
        </Button>
        <Button disabled={!state} onClick={() => act("mute")}>
          {muted ? "取消静音" : "静音"}
        </Button>
      </div>

      {listening && <TalkForm state={state} onSay={say} onClose={closeTalk} />}

      <div className="sw-spoken">
        <p className="sw-label">设备播报（用文字显示，不发声）</p>
        <div aria-live="polite">
          <p key={spoken.id}>{spoken.text || (spoken.id ? "已收起" : "还没有播报")}</p>
        </div>
      </div>

      <div className="sw-gestures">
        {GESTURES.map(([kind, label, gesture]) => (
          <Button key={kind} disabled={!state} onClick={() => act(kind)}>
            {label}
            <span>{gesture}</span>
          </Button>
        ))}
      </div>

      <p className="sw-note">胸前的屏幕朝外，别人看得见，所以平时不显示内容。</p>
      <p className="sw-note" id="sw-keys">
        长按圆屏说话。键盘：先选中圆屏，左右键翻页，上键抬起，下键放下，Enter 下一条，Shift+Enter 进入，空格说话，M 静音。
      </p>
      {state && <p className="sw-note">模拟电量 {state.battery}%</p>}
    </div>
  );
}
