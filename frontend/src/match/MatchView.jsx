import { useState } from "react";
import { api } from "./api.js";
import { useApp, useLoad } from "../lib/app.jsx";
import { Avatar, Button, Chip, Empty, ErrorNote, Field, List, Loading, Notice, Page, PageHeader, Row, Select, SimTag, TextArea } from "../ui/index.js";
import { useRefocus } from "../lib/focus.js";
import { about } from "../lib/person.js";
import { useMood } from "../lib/mood.js";
import "./match.css";

export default function MatchView({ explorationId }) {
  return explorationId ? <MatchDetail explorationId={explorationId} /> : <MatchIndex />;
}

/* ---------- 没有指定探索：列出可以用来匹配的事 ---------- */

function MatchIndex() {
  const { navigate } = useApp();
  useMood({ dawn: 0.4, calm: 0.2 });
  const { data, error, reload } = useLoad(async () => {
    const [{ items }, { profiles }] = await Promise.all([api.listItems(), api.matchProfiles()]);
    return { items, profiles };
  });

  let content;
  if (!data) {
    content = error ? <ErrorNote error={error} onRetry={reload} /> : <Loading />;
  } else {
    const profileOf = new Map(data.profiles.map((p) => [p.exploration_id, p]));
    const ready = data.items.filter((item) => item.exploration?.status === "confirmed");
    content = ready.length ? (
      <List>
        {ready.map((item) => (
          <Row
            key={item.id}
            href={`#/match/${item.exploration.id}`}
            title={item.title}
            note={
              <span className="match-tags">
                <Chip>{item.exploration.need.label}</Chip>
                {item.activity_label ? <Chip>{item.activity_label}</Chip> : "还没有选活动"}
              </span>
            }
            end={profileOf.get(item.exploration.id)?.active ? <span className="match-on">匹配已开启</span> : "未开启"}
          />
        ))}
      </List>
    ) : (
      <Empty
        title="还没有可以用来匹配的事"
        action={
          <Button variant="primary" onClick={() => navigate("/list")}>
            去清单选一件
          </Button>
        }
      >
        先从清单里选一件今年没做成的事，回答三个问题，并确认自己的需求。
      </Empty>
    );
  }

  return (
    <Page>
      <PageHeader back={{ href: "#/tree", label: "主页" }} title="匹配" />
      {content}
    </Page>
  );
}

/* ---------- 某一次探索的匹配 ---------- */

function MatchDetail({ explorationId }) {
  const { data, error, reload } = useLoad(async () => {
    const exploration = await api.getExploration(explorationId);
    if (exploration.status !== "confirmed" || exploration.support_notice) return { exploration };
    const [found, { profiles }] = await Promise.all([api.matches(explorationId), api.matchProfiles()]);
    return { exploration, ...found, profiles };
  }, [explorationId]);
  // 有人和你一样时，第二团光从另一边升起。
  const met = data?.matches?.length > 0;
  useMood({ dawn: met ? 0.78 : 0.66, meet: met ? 0.45 : 0 });

  return (
    <Page>
      <PageHeader
        back={{ href: "#/match", label: "全部匹配" }}
        title={met ? "你的遗憾，有人看见。" : "匹配"}
        lead={data && `从「${data.exploration.item_title}」出发`}
      />
      {error && <ErrorNote error={error} onRetry={reload} />}
      {!data && !error && <Loading />}
      {data && <MatchBody data={data} />}
    </Page>
  );
}

function MatchBody({ data }) {
  const { navigate } = useApp();
  const { exploration, profile, matches, rule, profiles } = data;
  const [editing, setEditing] = useState(false);
  const active = Boolean(profile?.active);
  const focusRef = useRefocus(`${active}-${editing}`);

  if (exploration.support_notice) {
    return (
      <Notice tone="support" title="先照顾好自己">
        {exploration.support_notice}
      </Notice>
    );
  }
  if (exploration.status !== "confirmed") {
    return (
      <Empty
        title="这次探索还没有确认"
        action={
          <Button variant="primary" onClick={() => navigate(`/explore/${exploration.id}`)}>
            回到这次探索
          </Button>
        }
      >
        匹配要用到你自己确认过的需求。先完成这次探索，再回来。
      </Empty>
    );
  }
  if (!exploration.activity_key) return <ChooseActivity exploration={exploration} />;

  return (
    <div className="match-body" ref={focusRef} tabIndex={-1}>
      {active && !editing ? (
        <ActiveBar profile={profile} onEdit={() => setEditing(true)} />
      ) : (
        <OptIn
          exploration={exploration}
          profile={profile}
          onDone={() => setEditing(false)}
          onCancel={active ? () => setEditing(false) : null}
        />
      )}
      {active && <Matches matches={matches} />}
      <p className="match-rule">{rule}</p>
    </div>
  );
}

function ChooseActivity({ exploration }) {
  const { meta, bump } = useApp();
  const [activity, setActivity] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.updateItem(exploration.item_id, { activity_key: activity });
      bump();
    } catch (e) {
      setError(e);
    }
    setBusy(false);
  }

  return (
    <form className="match-form" onSubmit={submit}>
      <Field label="这件事属于哪种活动？" hint="选好以后，才能找到想做同一件事的人。">
        <Select
          value={activity}
          onChange={setActivity}
          options={[{ value: "", label: "请选择" }, ...meta.activities.map(({ key, label }) => ({ value: key, label }))]}
        />
      </Field>
      {error && <ErrorNote error={error} />}
      <div className="match-actions">
        <Button type="submit" variant="primary" busy={busy} disabled={!activity}>
          保存
        </Button>
        <Button variant="link" href="#/list">
          都不是，回到清单
        </Button>
      </div>
    </form>
  );
}

function useCloseProfile(profile) {
  const { bump, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function close() {
    setBusy(true);
    setError(null);
    try {
      await api.saveProfile({
        exploration_id: profile.exploration_id,
        share_note: profile.share_note,
        active: false,
      });
      toast("匹配已关闭，已有的连接不受影响。");
      bump();
    } catch (e) {
      setError(e);
    }
    setBusy(false);
  }
  return { busy, error, close };
}

function ActiveBar({ profile, onEdit }) {
  const { busy, error, close } = useCloseProfile(profile);
  return (
    <section className="match-active" aria-label="我的匹配">
      <div>
        <p className="match-active-state">匹配已开启</p>
        <p>
          别人看到的是：想「{profile.activity.label}」，在意「{profile.need.label}」
          {profile.share_note && <>，以及你写的「{profile.share_note}」</>}
        </p>
      </div>
      <div className="match-actions">
        <Button onClick={onEdit}>改这句话</Button>
        <Button busy={busy} onClick={close}>
          关闭匹配
        </Button>
      </div>
      {error && <ErrorNote error={error} />}
    </section>
  );
}

function OptIn({ exploration, profile, onDone, onCancel }) {
  const { me, bump, activityLabel } = useApp();
  const [note, setNote] = useState(profile?.share_note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.saveProfile({ exploration_id: exploration.id, share_note: note.trim(), active: true });
      bump();
      onDone();
    } catch (e) {
      setError(e);
    }
    setBusy(false);
  }

  return (
    <form className="match-form" onSubmit={submit}>
      <div className="match-visibility">
        <section>
          <h2>别人会看到</h2>
          <dl>
            <div>
              <dt>想做的事</dt>
              <dd>{activityLabel(exploration.activity_key)}</dd>
            </div>
            <div>
              <dt>需求</dt>
              <dd>{exploration.confirmed_need.label}</dd>
            </div>
            <div>
              <dt>你写的这一句</dt>
              <dd>{note.trim() || <span className="match-blank">还没有写</span>}</dd>
            </div>
            <div>
              <dt>名片</dt>
              <dd>
                {[me.display_name, me.city, me.bio && "以及你的简介"].filter(Boolean).join("，")}
              </dd>
            </div>
          </dl>
        </section>
        <section className="match-hidden">
          <h2>别人看不到</h2>
          <ul>
            <li>你对这件事的遗憾程度</li>
            <li>你在探索里的回答</li>
            <li>你写给自己的话</li>
            <li>清单里的其它事</li>
          </ul>
        </section>
      </div>
      <Field label="写一句愿意让对方看到的话" hint="最多 200 字。不要写电话、住址这类信息。">
        <TextArea
          rows={2}
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="比如：想找人一起，慢慢走上去等天亮。"
        />
      </Field>
      {error && <ErrorNote error={error} />}
      <div className="match-actions">
        <Button type="submit" variant="primary" busy={busy} disabled={!note.trim()}>
          {onCancel ? "保存" : "开启匹配"}
        </Button>
        {onCancel ? <Button onClick={onCancel}>取消</Button> : <span>开启后随时可以关闭。</span>}
      </div>
    </form>
  );
}

function Matches({ matches }) {
  if (!matches.length) {
    return (
      <Empty title="现在还没有这样的人">
        没有人同时想做这件事、又怀着同一种需求。匹配会一直开着，直到你关闭它。
      </Empty>
    );
  }
  return (
    <section>
      <p>
        有 {matches.length} 个人，也想{matches[0].activity.label}，要的也是{matches[0].need.label}。你写下的回答，他们看不到。
      </p>
      <ul className="match-results">
        {matches.map((match) => (
          <MatchRow key={match.user.id} match={match} />
        ))}
      </ul>
    </section>
  );
}

function MatchRow({ match }) {
  const { user, share_note, twin_available, connection, real } = match;
  const [writing, setWriting] = useState(false);
  return (
    <li className="match-row">
      <div className="match-person">
        {share_note && <blockquote>{share_note}</blockquote>}
        <div className="match-person-head">
          <Avatar user={user} size={44} />
          <div>
            <h3>
              {user.display_name} {!real && <SimTag>虚构人物</SimTag>}
            </h3>
            <p>{about(user)}</p>
          </div>
        </div>
        {twin_available && <p className="match-bio">连接以后，也可以和 TA 同意开放的模拟数字人聊聊。</p>}
        {writing ? (
          <ConnectForm match={match} onCancel={() => setWriting(false)} />
        ) : (
          <ConnectState connection={connection} real={real} name={user.display_name} onStart={() => setWriting(true)} />
        )}
      </div>
    </li>
  );
}

function ConnectState({ connection, real, name, onStart }) {
  const { navigate } = useApp();
  if (connection?.status === "accepted") {
    return (
      <div className="match-actions">
        <Button variant="primary" onClick={() => navigate(`/connections/${connection.id}`)}>
          已连接，去聊聊
        </Button>
      </div>
    );
  }
  if (connection?.status === "pending") {
    return (
      <div className="match-actions">
        <Button onClick={() => navigate(`/connections/${connection.id}`)}>{real ? "有一个招呼在等回应" : `等 ${name} 回应`}，去看看</Button>
      </div>
    );
  }
  if (connection?.status === "declined") {
    return <p className="match-bio">{real ? "上一次没有连上" : `${name} 婉拒了上一次连接`}，所以这里不再重复发起。</p>;
  }
  return (
    <div className="match-actions">
      <Button variant="primary" onClick={onStart}>
        {connection ? "重新发起连接" : "发起连接"}
      </Button>
    </div>
  );
}

function ConnectForm({ match, onCancel }) {
  const { bump, navigate } = useApp();
  const { user, activity, need } = match;
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const connection = await api.connect({
        target_user_id: user.id,
        activity_key: activity.key,
        need_key: need.key,
        message: message.trim(),
      });
      bump();
      navigate(`/connections/${connection.id}`);
    } catch (e) {
      setError(e);
      setBusy(false);
      if (e.status === 409) bump();
    }
  }

  return (
    <form className="match-connect" onSubmit={submit}>
      <Field label={`想先对 ${user.display_name} 说的话（选填）`} hint="对方同意以后，你们才能互相写信。">
        <TextArea rows={2} maxLength={200} autoFocus value={message} onChange={(e) => setMessage(e.target.value)} />
      </Field>
      {error && <ErrorNote error={error} />}
      <div className="match-actions">
        <Button type="submit" variant="primary" busy={busy}>
          发出连接请求
        </Button>
        <Button onClick={onCancel}>取消</Button>
      </div>
    </form>
  );
}
