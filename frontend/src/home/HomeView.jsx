import { useEffect, useMemo, useRef, useState } from "react";
import Weather from "../backdrops/Weather.jsx";
import { FORMS, useForm } from "../forms/index.js";
import { pinch, step, wayTo } from "../forms/journey.js";
import { capture, morph } from "../forms/morph.js";
import { iconImage } from "../icons/art.js";
import { iconFor, iconLabel } from "../icons/match.js";
import { api, post } from "../lib/api.js";
import { useApp, useLoad } from "../lib/app.jsx";
import { claimTitleFocus } from "../lib/focus.js";
import { useTheme } from "../themes/index.jsx";
import { Button, Confirm, ErrorNote, Input } from "../ui/index.js";
import { wishOf } from "../lib/wish.js";
import { canRecord, record } from "../lib/record.js";
import { pulse, useMood } from "../lib/mood.js";
import { Slot } from "../lib/parts.jsx";
import { skyNow, takeSky } from "../lib/sky.js";
import { curve, isStill } from "../motion/index.js";
import { Stage } from "../stage/stage.js";
import Looks from "./Looks.jsx";
import { useMicDoor } from "./micDoor.js";
import { blockTouchMenu, holdStill, slidOff } from "./press.js";
import "./home.css";

const SHORT = 400; // 按住不到这么多毫秒，不算说话
const ASKING = 900; // 麦克风这么久才好，说明手机弹出了许可
const BEAT = 60; // 多久看一次声音有多响
const LONG = 60; // 一件事最多几个字
const SKY_EVERY = 5 * 60_000;

const lamp = (item) => ({ ...item, key: item.scene?.icon ?? iconFor(item.title), done: item.status === "done" });

// 邻岛通向哪一页
const roadTo = ({ tie, tie_id }) => `/${tie === "friend" ? "connections" : "bonds"}/${tie_id}`;

// 一个画面，一个动作：按住说话，松手，这件事就长出来。长成什么样由形式和主题决定。
// 长完就放人走：只留一句话和「好了」，点了以后界面退场。
export default function HomeView() {
  const { me, bump, toast, navigate, rest, setRest } = useApp();
  const { theme } = useTheme();
  const { form, setForm } = useForm();
  const heading = useRef(null);
  const canvas = useRef(null);
  const veil = useRef(null);
  const left = useRef(null); // 换形式时，上一种的样子
  const list = useRef(null);
  const words = useRef(null);
  const foot = useRef(null);
  const stage = useRef(null);
  const talk = useRef(null); // 正在说的 {at, take, timer}
  const turn = useRef(0);
  const [holding, setHolding] = useState(false);
  const [hearing, setHearing] = useState(false); // 说完了，正在听写
  const [typing, setTyping] = useState(false);
  const micDoor = useMicDoor();
  const finger = useRef(null); // 按着圆球的那根手指，别的手指不算
  const ball = useRef(null);
  const [free, setFree] = useState(false); // 按着时被手机打断了：接着录，点一下圆球结束
  const [away, setAway] = useState(false); // 滑出圆球了，松开就不记
  const [asking, setAsking] = useState(false); // 正在问要不要去能用麦克风的入口
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [grown, setGrown] = useState(null); // 刚长出来的那一件；outside 表示是从别处记下的
  const [playing, setPlaying] = useState(false);
  const [support, setSupport] = useState(null); // 听到难过的话时，只给求助信息
  const [near, setNear] = useState(null);
  const [close, setClose] = useState(false); // 镜头拉近了，看不到全景
  const [level, setLevel] = useState(1); // 自己有几个停靠点的形式：停在第几个
  const [open, setOpen] = useState(null); // 点开的那件事的 id
  const lit = useRef(null); // 刚在这一页点亮的那件事的 id
  const last = useRef({ made: [], again: null }); // 这一回新记下的，和从「想做」改成「做到」的，点错了能撤回
  const { data, error, reload } = useLoad(async () => {
    const { year } = await api.regrets();
    const { items } = await api.listItems();
    const neighbours = await api.neighbours().catch(() => []); // 没有邻岛，首页照常
    return { year, items, neighbours };
  }, []);
  const lamps = useMemo(() => data && form.pick(data.items, data.year).map(lamp), [data, form]);
  const count = lamps?.filter((l) => l.done).length ?? 0;
  useMood({ dawn: 0.5 + Math.min(0.24, count * 0.02), calm: holding ? 0.35 : 0, side: 0.2, bare: true });

  useEffect(() => {
    const next = new (form.Stage ?? Stage)(canvas.current, {
      look: theme.tree,
      form,
      loadImage: (key) => iconImage(key, theme),
      pulse,
      still: isStill(),
      onDone: () => setPlaying(false),
      seed: me.id,
      signs: true,
      ...skyNow(theme.hour),
      onSky: takeSky,
      onNear: setClose,
      onLevel: (at) => {
        setLevel(at);
        setNear(null);
      },
      onEdge: walk,
    });
    stage.current = next;
    const letGo = next.camera ? null : pinch(canvas.current, walk);
    const onResize = () => next.resize();
    window.addEventListener("resize", onResize);
    const clock = setInterval(() => next.setSky?.(skyNow(theme.hour)), SKY_EVERY);
    return () => {
      clearInterval(clock);
      takeSky(null);
      setClose(false);
      setNear(null);
      window.removeEventListener("resize", onResize);
      clearInterval(talk.current?.timer);
      talk.current?.take?.cancel();
      talk.current = null;
      setHolding(false);
      letGo?.();
      left.current = capture(next);
      next.destroy();
    };
  }, [theme, form]);

  useEffect(() => claimTitleFocus(heading.current), []);

  useEffect(() => {
    // 自己说的那件还没拿到 id 时先不更新，免得把它当成别处来的
    if (!lamps || saving) return;
    const fresh = stage.current.setItems(lamps);
    if (!fresh) return;
    setPlaying(Boolean(stage.current.show));
    setSupport(null);
    setGrown({ ...fresh, outside: fresh.id !== lit.current });
  }, [lamps, saving, theme, form]);

  useEffect(() => {
    if (data) stage.current.setNeighbours?.(data.neighbours);
  }, [data, theme, form]);

  // 新画面摆好以后，从上一种平滑地变过来
  useEffect(() => {
    const from = left.current;
    left.current = null;
    if (!from || !lamps || isStill()) return;
    const way = wayTo(from.id, form.id);
    stage.current.arrive?.(from.layout === form.layout && from.pose);
    return morph(veil.current, from, stage.current, { way, colors: theme.swatch, move: curve(theme.motion.morph), hop: curve(theme.motion.grow) });
  }, [theme, form]);

  // 收起以后，焦点回到这件事的按钮上
  useEffect(() => {
    if (open !== null) return () => list.current?.querySelector(`[data-id="${open}"]`)?.focus();
  }, [open]);

  // 拉到头了还在拉：走进远一层或近一层；最近的一层再往里，就是手指底下的那件事
  function walk(way, x, y) {
    if (talk.current || stage.current.show) return;
    const next = step(FORMS, form.id, way);
    if (next) return setForm(next.id);
    const hit = way === "in" && stage.current.point(x, y);
    if (hit?.item) setOpen(hit.item.id);
  }

  // 加减号往里、往外走一步到哪儿，返回名字；没有路了返回 undefined
  const ahead = (way) => (form.stops ? form.stops[level + (way === "in" ? 1 : -1)] : step(FORMS, form.id, way)?.name);
  const go = (way) => (form.stops ? stage.current.travel(way) : walk(way));

  async function plant(title) {
    const show = { id: `new-${++turn.current}`, title, key: iconFor(title) };
    setTyping(false);
    setSaving(true);
    setPlaying(true);
    setGrown(null);
    setSupport(null);
    stage.current.release(show);
    try {
      const item = await api.createItem({ title, status: "done" });
      last.current.made.push(item.id);
      stage.current.saved(show, item.id);
      setGrown({ ...show });
      bump();
    } catch (failure) {
      stage.current.fail();
      sorry(failure, title);
    }
    setSaving(false);
  }

  // 没记上：写的字放回去，不用再写一遍
  function sorry(failure, title) {
    if (failure.code === "support_notice") return setSupport(failure.message);
    toast(failure.message, "error");
    setDraft(title);
    setTyping(true);
  }

  // 想做的事：留一块空地
  async function hope(title) {
    setTyping(false);
    setSaving(true);
    setGrown(null);
    setSupport(null);
    try {
      lit.current = (await api.createItem({ title, status: "open" })).id;
      last.current.made.push(lit.current);
      bump();
      if (!form.spare) toast("记下了");
    } catch (failure) {
      sorry(failure, title);
    }
    setSaving(false);
  }

  // 听错了、点错了：新记的拿掉，改成「做到」的改回去
  async function takeBack() {
    setSaving(true);
    const { made, again } = last.current;
    try {
      while (made.length) {
        await api.deleteItem(made.at(-1));
        made.pop();
      }
      if (again) await api.updateItem(again, { status: "open" });
      last.current.again = null;
      lit.current = null;
      setGrown(null);
    } catch (failure) {
      toast(failure.message, "error");
    }
    bump();
    setSaving(false);
  }

  function write(done) {
    const title = draft.trim();
    if (!title || saving) return;
    setDraft("");
    last.current = { made: [], again: null };
    if (!done) return hope(wishOf(title) ?? title);
    stage.current.hold(title.length);
    stage.current.hear(title);
    plant(title);
  }

  // 用不了麦克风（手机上的 http 页面、没允许、没有麦克风）时，写下来也一样
  function writeInstead(why) {
    if (why) toast(why);
    setTyping(true);
  }

  useEffect(() => holdStill(ball.current), []);

  // 切到别的应用就不录了
  useEffect(() => {
    const look = () => document.hidden && lift(true);
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  });

  async function press(touch = false) {
    if (talk.current || hearing || saving || !data) return;
    const now = { at: performance.now(), touch, none: !canRecord() };
    talk.current = now;
    setGrown(null);
    setNear(null);
    setSupport(null);
    setHolding(true);
    stage.current.hold(12);
    if (now.none) return; // 松手再说：手指还按着时换掉按钮，手机会当成别的手势
    try {
      now.take = await record(() => lift(false));
    } catch (failure) {
      if (talk.current !== now) return; // 已经松手了，那边会说
      stop();
      return writeInstead(failure.name === "NotAllowedError" ? "没有允许麦克风。在网址左边的图标里打开，或者写下来。" : "没有用上麦克风，写下来也一样。");
    }
    if (talk.current !== now) return now.take.cancel();
    if (now.brief) {
      if (performance.now() - now.at < ASKING) return lift(false); // 只是碰了一下
      setFree(true); // 刚才在等人点「允许」，手自然松开了
    }
    now.at = performance.now();
    now.timer = setInterval(() => {
      const loud = now.take.level();
      stage.current.level = loud;
      pulse(loud * 0.2);
    }, BEAT);
  }

  function release(event, cancelled) {
    if (event.pointerId !== finger.current) return;
    finger.current = null;
    setAway(false);
    const now = talk.current;
    // 不是自己松的手（弹出麦克风许可、手机的长按手势），或者还没许可就松了：接着录
    if (now?.touch && !now.none && (cancelled || !now.take)) {
      now.free = true;
      now.brief = !cancelled;
      return setFree(cancelled);
    }
    lift((cancelled && !now?.none) || slidOff(event.currentTarget.getBoundingClientRect(), event.clientX, event.clientY));
  }

  function stop() {
    clearInterval(talk.current?.timer);
    talk.current = null;
    setFree(false);
    setHolding(false);
    stage.current.cancel();
  }

  async function lift(cancelled) {
    const now = talk.current;
    if (!now) return;
    if (now.none) {
      stop();
      if (cancelled) return;
      return micDoor ? setAsking(true) : writeInstead();
    }
    const long = now.take && !(now.brief && !free) && performance.now() - now.at >= SHORT;
    stop();
    if (cancelled || !long) {
      now.take?.cancel();
      if (!cancelled) toast(now.take ? "再按久一点，说完再松手" : "麦克风好了以后，按住再说");
      return;
    }
    setHearing(true);
    try {
      const { text } = await post("/listen", await now.take.stop());
      if (text) await note(text);
      else toast("没听清，再说一次");
    } catch (failure) {
      writeInstead(failure.status === 501 ? "这台电脑现在听不了，写下来也一样。" : failure.message);
    }
    setHearing(false);
  }

  // 听到的话 → 要记的事。挑不出来就放进输入框，由人来定
  async function note(text) {
    let found;
    try {
      found = await post("/live/pick", { said: [{ me: true, text }] });
    } catch {
      const wish = wishOf(text); // 没有 Claude 时照原话记
      found = { items: [{ title: (wish ?? text).replace(/[。！!，,]+$/, ""), done: !wish }] };
    }
    if (found.support) return setSupport(found.support);
    const [first, ...more] = found.items.map((one) => ({ ...one, title: one.title.slice(0, LONG) }));
    if (!first) {
      setDraft(text.slice(0, LONG));
      return writeInstead();
    }
    last.current = { made: [], again: null };
    for (const one of more) last.current.made.push((await api.createItem({ title: one.title, status: one.done ? "done" : "open" })).id);
    if (!first.done) return hope(first.title);
    stage.current.hold(first.title.length);
    stage.current.hear(first.title);
    return plant(first.title);
  }

  const opened = lamps?.find((l) => l.id === open);
  const farewell = Boolean(grown && !grown.outside && !playing);
  useEffect(() => {
    stage.current.resting = rest || farewell;
  }, [rest, farewell, theme, form]);

  // 字和按钮占了地方，画面让开它们；退场以后用满整个画面
  const talking = holding || hearing || playing || farewell; // 这时字都收起来了，先不挪
  useEffect(() => {
    if (talking && !rest) return;
    const make = () => stage.current.avoid?.(...(rest ? [] : [words.current.getBoundingClientRect(), foot.current.getBoundingClientRect()]));
    make();
    const watch = new ResizeObserver(make);
    [words.current, foot.current, canvas.current].forEach((element) => watch.observe(element));
    return () => watch.disconnect();
  }, [rest, talking, theme, form]);

  const isPressKey = (event) => event.key === " " || event.key === "Enter";

  return (
    <div className="tree" onContextMenu={blockTouchMenu} data-typing={typing} data-holding={holding} data-playing={playing} data-farewell={farewell} data-land={Boolean(form.sky)} data-close={close}>
      {form.sky && <Weather />}
      <canvas
        ref={canvas}
        className="tree-canvas"
        data-near={Boolean(near)}
        aria-hidden="true"
        onPointerMove={(e) => setNear(stage.current.point(e.clientX, e.clientY))}
        onPointerDown={(e) => setNear(stage.current.point(e.clientX, e.clientY))}
        onPointerLeave={() => setNear(null)}
        onClick={(e) => {
          if (playing) return stage.current.finish(); // 不想等，点一下就到最后
          const hit = stage.current.point(e.clientX, e.clientY);
          if (hit?.item) setOpen(hit.item.id);
          else if (hit?.area) stage.current.visit(hit.area);
          else if (hit?.neighbour) navigate(roadTo(hit.neighbour));
        }}
      />
      <canvas ref={veil} className="tree-canvas tree-veil" aria-hidden="true" width="0" height="0" />
      <div ref={words} className="tree-words">
        <h1 ref={heading} tabIndex={-1}>
          {form.name}
        </h1>
        {data && <p><a className="tree-tally" href="#/list">{form.tally(data.year, count, lamps.length - count)} ›</a></p>}
        {data && <Looks seed={me.id} itemsOf={(one) => one.pick(data.items, data.year).map(lamp)} />}
        {data && <Slot name="home.beside" />}
        {error && <ErrorNote error={error} onRetry={reload} />}
        <Slot
          name="home.words"
          year={data?.year}
          items={data?.items}
          busy={holding || hearing || playing}
          resting={rest}
          onLit={(id) => {
            lit.current = id;
            last.current = { made: [], again: id };
          }}
        />
      </div>
      {close && !talking && (
        <Button className="tree-whole" onClick={() => stage.current.frameAll()}>
          {form.whole}
        </Button>
      )}
      {!talking && !rest && (ahead("in") || ahead("out")) && (
        <div className="tree-walk">
          {[["in", "＋"], ["out", "−"]].map(([way, sign]) => {
            const next = ahead(way);
            return (
              <button key={way} type="button" disabled={!next} aria-label={next ? `${way === "in" ? "走近" : "拉远"}，看${next}` : way === "in" ? "已经最近了" : "已经最远了"} onClick={() => go(way)}>
                {sign}
              </button>
            );
          })}
        </div>
      )}
      {near?.item && (
        <p className="tree-label" style={{ left: near.x, top: near.y + near.r }}>
          {near.item.title}
        </p>
      )}
      {data?.neighbours.length > 0 && form.harbour && (
        <ul className="tree-list" aria-label="连着的岛">
          {data.neighbours.map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => navigate(roadTo(n))}>
                {n.name}的岛（做成了 {n.count} 件）
              </button>
            </li>
          ))}
        </ul>
      )}
      <ul ref={list} className="tree-list" aria-label={form.place}>
        {lamps?.map((l) => (
          <li key={l.id}>
            <button
              type="button"
              data-id={l.id}
              onClick={() => setOpen(l.id)}
              onFocus={(e) => e.currentTarget.matches(":focus-visible") && setNear(stage.current.look(l.id))}
              onBlur={() => setNear(stage.current.look(null))}
            >
              {l.title}（{iconLabel(l.key)}{!l.done && `，${form.spare}`}）
            </button>
          </li>
        ))}
      </ul>

      <div ref={foot} className="tree-foot">
        <div className="tree-status" role="status">
          {support}
          {grown && (
            <Slot
              name="home.grown"
              item={grown}
              ready={!playing}
              otherwise={playing ? null : `「${grown.title}」${grown.done === false ? form.ready : form.done}。`}
            />
          )}
        </div>
        {farewell && (
          <div className="tree-done">
            {(last.current.made.length > 0 || last.current.again) && (
              <Button busy={saving} onClick={takeBack}>
                撤回
              </Button>
            )}
            <Button
              autoFocus
              variant="primary"
              disabled={saving}
              onClick={() => {
                setGrown(null);
                setRest(true);
              }}
            >
              好了
            </Button>
          </div>
        )}
        <button
          ref={ball}
          type="button"
          className="tree-press"
          aria-label={canRecord() || micDoor ? "按住说一件事" : "写一件事"}
          onPointerDown={(e) => {
            if (talk.current?.free) return lift(false);
            if (e.button || (finger.current !== null && talk.current)) return;
            setAway(false);
            finger.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            press(e.pointerType === "touch");
          }}
          onPointerMove={(e) => e.pointerId === finger.current && setAway(slidOff(e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY))}
          onPointerUp={(e) => release(e, false)}
          onPointerCancel={(e) => release(e, true)}
          onBlur={() => !talk.current?.touch && lift(true)}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (!isPressKey(e)) return;
            e.preventDefault();
            if (!e.repeat) press();
          }}
          onKeyUp={(e) => isPressKey(e) && lift(false)}
        />
        {typing ? (
          <form
            className="tree-type"
            onSubmit={(e) => {
              e.preventDefault();
              write(!wishOf(draft));
            }}
            onKeyDown={(e) => e.key === "Escape" && setTyping(false)}
          >
            <div className="ui-horizon">
              <Input
                autoFocus
                aria-label="写一件做过的，或者想做的事"
                placeholder="做了什么，想做什么"
                autoComplete="off"
                maxLength={60}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
            </div>
            <div className="tree-type-done">
              <Button variant={wishOf(draft) ? "quiet" : "primary"} disabled={!draft.trim()} onClick={() => write(true)}>
                做成了
              </Button>
              <Button variant={wishOf(draft) ? "primary" : "quiet"} disabled={!draft.trim()} onClick={() => write(false)}>
                想做
              </Button>
              <Button aria-label="不写了" onClick={() => setTyping(false)}>
                ×
              </Button>
            </div>
          </form>
        ) : (
          <p className="tree-hint">
            {free ? "说完点一下圆球" : holding ? (away ? "松手就不记" : `${form.grow}，滑开取消`) : hearing ? "正在听" : canRecord() || micDoor ? "按住说" : "点一下，写下来"}
            <button type="button" onClick={() => setTyping(true)}>
              自己写
            </button>
            {free && (
              <button type="button" className="tree-drop" onClick={() => lift(true)}>
                不记了
              </button>
            )}
            <Slot name="home.hint" />
          </p>
        )}
      </div>
      {rest && (
        <button
          type="button"
          className="tree-back"
          aria-label="回到页面"
          autoFocus
          onClick={() => {
            setRest(false);
            requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
          }}
        >
          <span aria-hidden="true">回来</span>
        </button>
      )}
      {opened && (
        <Slot
          name="home.opened"
          item={opened}
          from={() => stage.current.find(opened.id)}
          onLit={(id) => (lit.current = id)}
          onClose={() => setOpen(null)}
        />
      )}
      <Confirm
        open={asking}
        title="打开麦克风"
        body="手机会提醒「不是私密连接」：证书是现场这台电脑自己签的。苹果点「显示详细信息」「访问此网站」，安卓点「高级」「继续前往」，再允许麦克风。"
        confirmLabel="去打开"
        onConfirm={() => window.location.assign(micDoor)}
        onCancel={() => setAsking(false)}
      />
    </div>
  );
}
