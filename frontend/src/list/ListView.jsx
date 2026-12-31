import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { useApp, useLoad } from "../lib/app.jsx";
import { claimTitleFocus } from "../lib/focus.js";
import { Slot } from "../lib/parts.jsx";
import { useMood } from "../lib/mood.js";
import { Back, Button, Confirm, Empty, ErrorNote, Field, Input, List, Loading, Page, Radio, RadioGroup, Row, Select, TextArea } from "../ui/index.js";
import "./list.css";

const REGRET = ["没有", "有一点", "常想起", "很遗憾"];
const REGRET_IN_LIST = ["", "有一点遗憾", "常想起", "很遗憾"];

export default function ListView() {
  const { bump, toast, navigate } = useApp();
  const { data, error, loading, reload } = useLoad(
    () => Promise.all([api.listItems({}), api.regrets()]).then(([list, regrets]) => ({ ...list, regrets })),
    [],
  );
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(null); // 刚写下的一件遗憾
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(null);
  const [chosen, setChosen] = useState(null);
  const addButton = useRef(null);
  useMood({ dawn: 0.17 });

  if (!data) return error ? <ErrorNote error={error} onRetry={reload} /> : loading ? <Loading /> : null;

  const { items, summary, regrets } = data;
  const year = regrets.year;
  const open = items.filter((i) => i.status === "open");
  const done = items.filter((i) => i.status === "done");
  const hero = regrets.items.find((i) => i.id === chosen) ?? regrets.items[0];

  async function run(key, work) {
    setBusy(key);
    try {
      await work();
      return true;
    } catch (e) {
      toast(e.message, "error");
      return false;
    } finally {
      setBusy(null);
    }
  }

  const explore = (item) =>
    run(`explore-${item.id}`, async () => {
      const exploration = await api.startExploration(item.id);
      bump();
      navigate(`/explore/${exploration.id}`);
    });

  const setStatus = (item, status) =>
    run(`status-${item.id}`, async () => {
      await api.updateItem(item.id, { status });
      bump();
      toast(status === "done" ? `「${item.title}」，今天做到了。` : `「${item.title}」放回未完成。`);
    });

  const remove = () =>
    run("remove", async () => {
      await api.deleteItem(removing.id);
      setEditing(null);
      setRemoving(null);
      bump();
      toast("已删除。");
    });

  function closeAdd() {
    setAdding(false);
    addButton.current?.querySelector("button")?.focus();
  }

  const row = {
    year,
    busy,
    editing,
    onEdit: setEditing,
    onRemove: setRemoving,
    onExplore: explore,
    onStatus: setStatus,
  };

  const groups = [
    [`今年，${year}`, open.filter((i) => i.target_year === year)],
    ["以后", open.filter((i) => i.target_year > year).sort((a, b) => a.target_year - b.target_year)],
    ["往年留下的", open.filter((i) => i.target_year < year)],
  ].filter(([, list]) => list.length > 0);

  return (
    <Page className="list-page">
      <section className="list-hero" aria-labelledby="list-hero-title">
        <Back href="#/tree">主页</Back>
        {hero ? (
          <>
            <p className="list-hero-lead">
              {regrets.from_year}，还惦记着
            </p>
            <HeroTitle key={hero.id}>{hero.title}</HeroTitle>
            {hero.note && <p className="list-hero-note">{hero.note}</p>}
            <div className="list-hero-action">
              <Button variant="primary" busy={busy === `explore-${hero.id}`} onClick={() => explore(hero)}>
                {exploreLabel(hero, "从这件事开始")}
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="list-hero-lead">{year} 年</p>
            <HeroTitle>没有记下什么遗憾</HeroTitle>
          </>
        )}
        <div className="list-hero-foot">
          {regrets.items.length > 1 && (
            <ul className="list-others" aria-label="惦记的事">
              {regrets.items.map((item) => (
                <li key={item.id}>
                  <Button variant="choice" aria-pressed={item === hero} onClick={() => setChosen(item.id)}>
                    {item.title}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {items.length > 0 && (
            <p className="list-count">
              做到 {summary.done} 件
            </p>
          )}
        </div>
      </section>

      <section className="list-section" aria-labelledby="list-open-title">
        <div className="list-section-head">
          <h2 id="list-open-title">还没做的</h2>
          <span ref={addButton}>
            <Button variant="quiet" aria-expanded={adding} onClick={() => {
              setAdded(null);
              adding ? closeAdd() : setAdding(true);
            }}>
              {adding ? "收起" : "添一件事"}
            </Button>
          </span>
        </div>
        {adding && <ItemForm year={year} onClose={closeAdd} onAdded={(item) => item.regret_level > 0 && setAdded(item)} />}
        {added && <Slot name="list.added" item={added} />}
        {groups.length === 0 && !adding && (
          <Empty title="这里还空着">写下一件想做的事</Empty>
        )}
        {groups.map(([label, list]) => (
          <List key={label} title={label}>
            {list.map((item) => (
              <OpenRow key={item.id} item={item} {...row} />
            ))}
          </List>
        ))}
      </section>

      <section className="list-section" aria-labelledby="list-done-title">
        <div className="list-section-head">
          <h2 id="list-done-title">做到的</h2>
        </div>
        {done.length === 0 ? (
          <p className="list-quiet">还没有</p>
        ) : (
          byYear(done).map(([doneYear, list]) => (
            <List key={doneYear} title={doneYear}>
              {list.map((item) => (
                <DoneRow key={item.id} item={item} {...row} />
              ))}
            </List>
          ))
        )}
      </section>

      <Confirm
        open={removing !== null}
        title={`删除「${removing?.title ?? ""}」？`}
        body="这件事和围绕它的探索回答会一起删除，不能恢复。"
        confirmLabel="删除"
        danger
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </Page>
  );
}

function HeroTitle({ children }) {
  const heading = useRef(null);
  useEffect(() => claimTitleFocus(heading.current), []);
  return (
    <h1 ref={heading} id="list-hero-title" className="ui-reveal" tabIndex={-1}>
      {children}
    </h1>
  );
}

function exploreLabel(item, fresh) {
  if (!item.exploration) return fresh;
  return item.exploration.status === "confirmed" ? "回到这次探索" : "回到上次那里";
}

function byYear(items) {
  const years = new Map();
  for (const item of [...items].sort((a, b) => b.completed_on.localeCompare(a.completed_on))) {
    const key = item.completed_on.slice(0, 4);
    years.set(key, [...(years.get(key) ?? []), item]);
  }
  return [...years];
}

function OpenRow({ item, year, busy, editing, onEdit, onRemove, onExplore, onStatus }) {
  if (editing === item.id) return <EditRow item={item} year={year} onEdit={onEdit} onRemove={onRemove} />;
  const facts = [
    item.target_year !== year && `${item.target_year} 年`,
    REGRET_IN_LIST[item.regret_level],
    item.exploration?.need && `想要的是${item.exploration.need.label}`,
  ].filter(Boolean);
  return (
    <Row className="list-row">
      <div className="list-row-text">
        <p className="list-row-title">{item.title}</p>
        {item.note && <p className="list-row-note">{item.note}</p>}
        {facts.length > 0 && <p className="list-row-facts">{facts.join("，")}</p>}
      </div>
      <div className="list-row-actions">
        <Button variant="link" disabled={busy !== null} onClick={() => onStatus(item, "done")}>
          做到了
        </Button>
        <Button variant="link" disabled={busy !== null} onClick={() => onExplore(item)}>
          {exploreLabel(item, "探索")}
        </Button>
        <Button variant="link" aria-label={`编辑「${item.title}」`} onClick={() => onEdit(item.id)}>
          编辑
        </Button>
      </div>
    </Row>
  );
}

function DoneRow({ item, year, busy, editing, onEdit, onRemove, onStatus }) {
  if (editing === item.id) return <EditRow item={item} year={year} onEdit={onEdit} onRemove={onRemove} />;
  const [, month, day] = item.completed_on.split("-");
  return (
    <Row className="list-row">
      <div className="list-row-text">
        <p className="list-row-title">{item.title}</p>
        {item.note && <p className="list-row-note">{item.note}</p>}
        <p className="list-row-facts">
          {Number(month)} 月 {Number(day)} 日
        </p>
      </div>
      <div className="list-row-actions">
        <Button variant="link" disabled={busy !== null} onClick={() => onStatus(item, "open")}>
          改回未完成
        </Button>
        <Button variant="link" aria-label={`编辑「${item.title}」`} onClick={() => onEdit(item.id)}>
          编辑
        </Button>
      </div>
    </Row>
  );
}

function EditRow({ item, year, onEdit, onRemove }) {
  return (
    <Row className="list-row">
      <ItemForm item={item} year={year} onClose={() => onEdit(null)} onRemove={() => onRemove(item)} />
    </Row>
  );
}

function ItemForm({ item, year, onClose, onAdded, onRemove }) {
  const { meta, bump, toast } = useApp();
  const [form, setForm] = useState({
    title: item?.title ?? "",
    note: item?.note ?? "",
    target_year: item?.target_year ?? year,
    regret_level: item?.regret_level ?? 0,
    activity_key: item?.activity_key ?? "",
  });
  const [titleError, setTitleError] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const isOpen = item?.status !== "done";
  const set = (key) => (value) => setForm({ ...form, [key]: value });

  const years = [year, year + 1, year + 2, year + 3, year + 5, year + 10];
  if (item && !years.includes(item.target_year)) years.push(item.target_year);
  years.sort((a, b) => a - b);

  async function submit(e) {
    e.preventDefault();
    if (!form.title.trim()) {
      setTitleError("写下这件事是什么。");
      return;
    }
    setSaving(true);
    setError(null);
    const body = {
      title: form.title.trim(),
      note: form.note.trim(),
      activity_key: form.activity_key || null,
      ...(isOpen && {
        target_year: form.target_year,
        regret_level: form.regret_level,
      }),
    };
    try {
      const saved = await (item ? api.updateItem(item.id, body) : api.createItem(body));
      onAdded?.(saved);
      bump();
      toast(item ? "已保存。" : "写进清单了。");
      onClose();
    } catch (err) {
      setError(err);
      setSaving(false);
    }
  }

  return (
    <form className="list-form" onSubmit={submit} noValidate>
      <Field label="想做的事" error={titleError}>
        <Input
          autoFocus
          value={form.title}
          maxLength={80}
          onChange={(e) => {
            set("title")(e.target.value);
            setTitleError(null);
          }}
        />
      </Field>
      <Field label="备注（选填）">
        <TextArea rows={2} value={form.note} maxLength={1000} onChange={(e) => set("note")(e.target.value)} />
      </Field>
      <div className="list-form-pair">
        {isOpen && (
          <Field label="想在哪一年做">
            <Select
              value={form.target_year}
              onChange={set("target_year")}
              options={years.map((y) => ({ value: y, label: y === year ? `今年（${y}）` : String(y) }))}
            />
          </Field>
        )}
        <Field label="属于哪一类（选填）" hint="想找到同样想做这件事的人，需要先选一类。">
          <Select
            value={form.activity_key}
            onChange={set("activity_key")}
            options={[{ value: "", label: "不选" }, ...meta.activities.map(({ key, label }) => ({ value: key, label }))]}
          />
        </Field>
      </div>
      {isOpen && (
        <fieldset className="list-regret">
          <legend>想起它的时候，有多遗憾？</legend>
          <RadioGroup value={form.regret_level} onChange={set("regret_level")}>
            {REGRET.map((label, level) => (
              <label key={label}>
                <Radio value={level} />
                <span>{label}</span>
              </label>
            ))}
          </RadioGroup>
        </fieldset>
      )}
      {error && <ErrorNote error={error} />}
      <div className="list-form-actions">
        <Button type="submit" variant="primary" busy={saving}>
          {item ? "保存" : "写进清单"}
        </Button>
        <Button variant="quiet" onClick={onClose}>
          取消
        </Button>
        {onRemove && (
          <Button variant="danger" onClick={onRemove}>
            删除
          </Button>
        )}
      </div>
    </form>
  );
}
