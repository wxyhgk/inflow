import { useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { useApp, useLoad } from "../lib/app.jsx";
import { claimTitleFocus } from "../lib/focus.js";
import { Back, Button, Confirm, ErrorNote, Field, Loading, Notice, Page, Radio, RadioGroup, TextArea } from "../ui/index.js";
import { pulse, useMood } from "../lib/mood.js";
import { kindOf } from "./kind.js";
import "./explore.css";

// 每答一题，天就亮一点；看清之后，太阳离开地平线。
function skyFor(e) {
  if (!e || e.support_notice || e.status === "abandoned") return { dawn: 0.16, calm: 0.3 };
  return { dawn: e.status === "confirmed" ? 0.72 : [0.26, 0.38, 0.48, 0.58][e.step - 1] };
}

export default function ExploreView({ explorationId }) {
  const { bump, toast, navigate } = useApp();
  const { data, error, reload, setData } = useLoad(() => api.getExploration(explorationId), [explorationId]);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  // 只有在这个页面上提交后才移动焦点；设备推进时不打断正在做的事。
  const advancedHere = useRef(false);
  useMood(skyFor(data));

  if (!data || data.id !== Number(explorationId)) {
    return error ? <ErrorNote error={error} onRetry={reload} /> : <Loading />;
  }

  function accept(next) {
    advancedHere.current = true;
    setData(next);
    bump();
  }

  // 别处（例如设备）已经答过这一题：说明原因，再换到当前的题。
  function stale(err) {
    toast(err.message);
    reload();
  }

  async function abandon() {
    setBusy(true);
    try {
      await api.abandonExploration(data.id);
      navigate("/list");
      bump();
    } catch (e) {
      toast(e.message, "error");
      setBusy(false);
      setLeaving(false);
    }
  }

  async function restart() {
    setBusy(true);
    try {
      const next = await api.startExploration(data.item_id);
      bump();
      navigate(`/explore/${next.id}`);
    } catch (e) {
      toast(e.message, "error");
    }
    setBusy(false);
  }

  if (data.support_notice) {
    return (
      <Page>
        <div role="alert">
          <Notice tone="support" title="先停一下">
            {data.support_notice}
          </Notice>
        </div>
        <div className="explore-actions">
          <Button busy={busy} onClick={data.status === "active" ? abandon : () => navigate("/list")}>
            {data.status === "active" ? "结束这次探索，返回清单" : "返回清单"}
          </Button>
        </div>
      </Page>
    );
  }

  if (data.status === "abandoned") {
    return (
      <Page>
        <Subject title={data.item_title} />
        <Heading>这次探索已经结束</Heading>
        <div className="explore-actions">
          <Button variant="primary" busy={busy} onClick={restart}>
            重新开始
          </Button>
          <Button onClick={() => navigate("/list")}>返回清单</Button>
        </div>
      </Page>
    );
  }

  if (data.status === "confirmed") return <Confirmed exploration={data} focus={advancedHere.current} />;

  const deciding = data.step > data.total_steps;
  return (
    <Page>
      <Subject title={data.item_title}>
        <Progress step={data.step} total={data.total_steps} />
      </Subject>
      {deciding ? (
        <Decide exploration={data} focus={advancedHere.current} onDone={accept} />
      ) : (
        <Question key={data.step} exploration={data} focus={advancedHere.current} onDone={accept} onStale={stale} />
      )}
      <Answers answers={data.answers} />
      <footer className="explore-foot">
        <p>写下的回答只有你自己看得到。离开这一页，进度也会留着。</p>
        <Button variant="link" onClick={() => setLeaving(true)}>
          不继续这次探索
        </Button>
      </footer>
      <Confirm
        open={leaving}
        title="不继续这次探索？"
        body="这件事还会留在清单里，以后可以重新开始，但要从第一个问题答起。"
        confirmLabel="不继续了"
        onConfirm={abandon}
        onCancel={() => setLeaving(false)}
      />
    </Page>
  );
}

function Subject({ title, children }) {
  return (
    <div className="explore-subject">
      <Back href="#/list">清单</Back>
      <p>关于「{title}」</p>
      {children}
    </div>
  );
}

function Heading({ focus = false, className, children }) {
  const heading = useRef(null);
  useEffect(() => {
    if (focus) heading.current.focus();
    else claimTitleFocus(heading.current);
  }, []);
  return (
    <h1 ref={heading} tabIndex={-1} className={className}>
      {children}
    </h1>
  );
}

function Progress({ step, total }) {
  return (
    <div className="explore-progress">
      <span aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <i key={i} className={i + 1 < step ? "is-done" : i + 1 === step ? "is-now" : ""} />
        ))}
      </span>
      <p>{step > total ? "三个问题都答完了" : `第 ${step} 个问题，共 ${total} 个`}</p>
    </div>
  );
}

// 以 step 为 key：题目不变时，刷新不会动到草稿；题目变了才换成新的空白。
function Question({ exploration, focus, onDone, onStale }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    setSaving(true);
    setError(null);
    try {
      onDone(await api.answerExploration(exploration.id, exploration.step, draft.trim()));
    } catch (err) {
      setError(err);
      setSaving(false);
      if (err.status === 409) onStale(err);
    }
  }

  return (
    <form className="explore-question" onSubmit={submit}>
      <Heading>
        <label className="ui-reveal" htmlFor="explore-answer">
          {exploration.question}
        </label>
      </Heading>
      <TextArea
        id="explore-answer"
        rows={2}
        maxLength={1000}
        autoFocus={focus}
        placeholder="想到什么就写什么，一两句也可以。"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          pulse(0.14);
        }}
      />
      {error && <ErrorNote error={error} />}
      <div className="explore-actions">
        <Button type="submit" variant="primary" busy={saving} disabled={!draft.trim()}>
          {exploration.step === exploration.total_steps ? "写好了" : "下一个问题"}
        </Button>
      </div>
    </form>
  );
}

function Decide({ exploration, focus, onDone }) {
  const { meta } = useApp();
  const [need, setNeed] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [statement, setStatement] = useState("");
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const suggested = new Set(exploration.candidates.map((c) => c.need_key));
  const rest = meta.needs.filter((n) => !suggested.has(n.key));

  async function submit(e) {
    e.preventDefault();
    if (!need) return;
    setSaving(true);
    setError(null);
    try {
      onDone(await api.confirmExploration(exploration.id, { need_key: need, statement: statement.trim() }));
    } catch (err) {
      setError(err);
      setSaving(false);
    }
  }

  function pick(key) {
    setNeed(key);
    pulse(0.6);
  }

  return (
    <form className="explore-decide" onSubmit={submit}>
      <Heading focus={focus}>
        更像哪一种？
      </Heading>
      <p className="explore-lead">从你写的话里找的线索，不是结论。</p>
      <fieldset>
        <legend className="explore-sr">选一种最像的需求</legend>
        <RadioGroup value={need} onChange={pick}>
        <div className="explore-needs">
        {exploration.candidates.map((c) => (
          <label key={c.need_key} className="explore-need">
            <Radio value={c.need_key} />
            <span>
              <strong>{c.label}</strong>
              <span>{c.description}</span>
              {c.evidence.map((quote, i) => (
                <q key={i}>{quote}</q>
              ))}
              <span className="explore-need-reason">{c.reason}</span>
            </span>
          </label>
        ))}
        </div>
        {showAll ? (
          <div className="explore-needs explore-needs-rest">
            {rest.map((n) => (
              <label key={n.key} className="explore-need">
                <Radio value={n.key} />
                <span>
                  <strong>{n.label}</strong>
                  <span>{n.description}</span>
                </span>
              </label>
            ))}
          </div>
        ) : (
          <Button variant="link" onClick={() => setShowAll(true)}>
            都不太像，看看另外 {rest.length} 种
          </Button>
        )}
        </RadioGroup>
      </fieldset>
      <Field label="用自己的话说（选填）" hint="只有你自己看得到，不会用来匹配。">
        <TextArea rows={2} maxLength={1000} value={statement} onChange={(e) => setStatement(e.target.value)} />
      </Field>
      {error && <ErrorNote error={error} />}
      <div className="explore-actions">
        <Button type="submit" variant="primary" busy={saving} disabled={!need}>
          {need ? `确认是「${meta.needs.find((n) => n.key === need).label}」` : "先选一种"}
        </Button>
      </div>
    </form>
  );
}

function Confirmed({ exploration, focus }) {
  const { meta, navigate, bump, toast } = useApp();
  const { confirmed_need: need, activity_key: activity } = exploration;

  const [kind, setKind] = useState(() => activity || kindOf(exploration.item_title));
  const [busy, setBusy] = useState(false);

  // 类别点了这个按钮才存
  async function look() {
    setBusy(true);
    try {
      if (!activity) {
        await api.updateItem(exploration.item_id, { activity_key: kind });
        bump();
      }
      navigate(`/match/${exploration.id}`);
    } catch (e) {
      toast(e.message, "error");
      setBusy(false);
    }
  }

  return (
    <Page>
      <Subject title={exploration.item_title} />
      <div>
        <p className="explore-lead">你确认的需求是</p>
        <Heading focus={focus} className="explore-result ui-reveal">
          {need.label}
        </Heading>
        <p className="explore-lead">{meta.needs.find((n) => n.key === need.key).description}</p>
      </div>
      {exploration.statement && (
        <div className="explore-statement">
          <p>{exploration.statement}</p>
          <small>只有你自己看得到</small>
        </div>
      )}
      <section className="explore-next">
        <h2>也许有人和你一样</h2>
        <p>你同意之后才会开始找，你的回答不会给别人看。不找也没关系。</p>
        {!activity && (
          <div className="explore-actions" role="group" aria-label="这件事属于哪一类">
            {meta.activities.map(({ key, label }) => (
              <Button key={key} variant="choice" aria-pressed={kind === key} onClick={() => setKind(key)}>
                {label}
              </Button>
            ))}
          </div>
        )}
        <div className="explore-actions">
          <Button variant="primary" busy={busy} disabled={!kind} onClick={look}>
            {kind ? "去看谁也有同样的心愿" : "先选一类"}
          </Button>
          <Button onClick={() => navigate("/tree")}>今天先到这里</Button>
        </div>
      </section>
      <Answers answers={exploration.answers} />
    </Page>
  );
}

function Answers({ answers }) {
  if (answers.length === 0) return null;
  return (
    <section className="explore-answers" aria-label="你之前的回答">
      <h2>你写过的</h2>
      <dl>
        {answers.map((a) => (
          <div key={a.step}>
            <dt>{a.question}</dt>
            <dd>{a.answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
