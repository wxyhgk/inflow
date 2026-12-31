import { useState } from "react";
import { api } from "./api.js";
import { useApp, useLoad } from "../lib/app.jsx";
import { Avatar, Button, Checkbox, Chip, Confirm, Conversation, ErrorNote, Field, Loading, Notice, PageHeader, Radio, RadioGroup, SimTag, TextArea } from "../ui/index.js";
import { useRefocus } from "../lib/focus.js";
import { pulse, useMood } from "../lib/mood.js";
import "./twin.css";

const MAX_SAMPLES = 5;
const FICTIONAL_SAMPLES = [
  "其实我也没想好要怎么说呀，慢慢来吧。",
  "嗯，今天下班绕着湖走了一圈呢，风很舒服，不着急回家。",
  "说实话，我有点怕早起呀……但是真的想去看看，一步一步来。",
];
const AUDIENCE = { self: "只有我自己", connections: "我自己，和已经连接的人" };

export default function TwinView({ ownerId }) {
  return ownerId ? <TwinChat ownerId={ownerId} /> : <TwinIndex />;
}

function TwinIndex() {
  useMood({ dawn: 0.34, calm: 0.45 });
  const { data, error, reload, setData } = useLoad(async () => {
    const [{ twins }, { connections }] = await Promise.all([api.twins(), api.connections()]);
    return { twins, connections };
  });
  return (
    <>
      <PageHeader title="数字人" lead="按本人同意的语气回应，不是本人。">
        <SimTag>模拟数字人 · 非本人</SimTag>
      </PageHeader>
      {error && <ErrorNote error={error} onRetry={reload} />}
      {!data && !error && <Loading />}
      {data && (
        <div className="twin-page">
          <Mine
            mine={data.twins.find((t) => t.is_self)}
            onConsent={(consent) =>
              setData((d) => ({
                ...d,
                twins: d.twins.map((t) =>
                  t.is_self ? { ...t, consent, can_chat: consent.status === "granted" } : t,
                ),
              }))
            }
          />
          <Others
            twins={data.twins.filter((t) => !t.is_self)}
            connections={data.connections.filter((c) => c.status === "accepted")}
          />
        </div>
      )}
    </>
  );
}

/* ---------- 我的数字人 ---------- */

function Mine({ mine, onConsent }) {
  const { consent } = mine;
  const granted = consent.status === "granted";
  const [editing, setEditing] = useState(false);
  const heading = useRefocus(`${consent.status}-${editing}`);

  return (
    <section className="twin-mine">
      <h2 ref={heading} tabIndex={-1}>
        另一个自己
      </h2>
      {granted && !editing ? (
        <Granted consent={consent} ownerId={mine.owner.id} onConsent={onConsent} onEdit={() => setEditing(true)} />
      ) : (
        <>
          {consent.status === "revoked" && (
            <Notice title="你已经撤回同意">语气特征已清除，数字人停用了。想再用，需要重新填写并同意。</Notice>
          )}
          <ConsentForm
            consent={consent}
            onDone={(next) => {
              onConsent(next);
              setEditing(false);
            }}
            onCancel={editing ? () => setEditing(false) : null}
          />
        </>
      )}
    </section>
  );
}

function Granted({ consent, ownerId, onConsent, onEdit }) {
  const { bump, toast, navigate, needLabel } = useApp();
  const [revoking, setRevoking] = useState(false);

  async function revoke() {
    try {
      onConsent(await api.revokeConsent());
      bump();
      toast("已撤回同意，语气特征已清除。");
    } catch (e) {
      toast(e.message, "error");
    }
    setRevoking(false);
  }

  return (
    <>
      <dl className="twin-facts">
        <div>
          <dt>提取到的语气</dt>
          <dd>
            <ul>
              {consent.tone_summary.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </dd>
        </div>
        <div>
          <dt>谁能和它聊</dt>
          <dd>{AUDIENCE[consent.audience]}</dd>
        </div>
        <div>
          <dt>可以谈的话题</dt>
          <dd className="twin-chips">
            {consent.allowed_topics.map((key) => (
              <Chip key={key}>{needLabel(key)}</Chip>
            ))}
          </dd>
        </div>
      </dl>
      <div className="twin-actions">
        <Button variant="primary" onClick={() => navigate(`/twin/${ownerId}`)}>
          和另一个自己聊聊
        </Button>
        <Button onClick={onEdit}>重新设置</Button>
        <Button variant="danger" onClick={() => setRevoking(true)}>
          撤回同意
        </Button>
      </div>
      <Confirm
        open={revoking}
        danger
        title="撤回同意？"
        body="数字人会立即停用，提取到的语气特征会被清除。以前的对话记录仍在本机，可以在对话页清空。"
        confirmLabel="撤回同意"
        onConfirm={revoke}
        onCancel={() => setRevoking(false)}
      />
    </>
  );
}

function ConsentForm({ consent, onDone, onCancel }) {
  const { meta, bump } = useApp();
  const [audience, setAudience] = useState(consent.audience ?? "self");
  const [topics, setTopics] = useState(consent.allowed_topics);
  const [samples, setSamples] = useState([""]);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const written = samples.map((s) => s.trim()).filter(Boolean);
  const missing = [
    !topics.length && "选至少一个话题",
    !written.length && "写至少一段话",
    !agreed && "勾选同意",
  ].filter(Boolean);

  async function submit(event) {
    event.preventDefault();
    if (missing.length) return;
    setBusy(true);
    setError(null);
    try {
      const next = await api.grantConsent({
        acknowledged: true,
        audience,
        allowed_topics: topics,
        samples: written,
      });
      onDone(next);
      bump();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  return (
    <form className="twin-form" onSubmit={submit}>
      <p>它会用接近你的语气，陪你把一件事慢慢想清楚。开启之前，请先看看它会用到什么。</p>
      <div className="twin-uses">
        <section>
          <h3>会用到</h3>
          <ul>
            <li>从你写的几段话里提取的语气：句子长短、常用的开头和语气词</li>
            <li>你授权的话题</li>
            <li>你确认过的需求和对应的那件事，只在你和自己聊时提起</li>
            <li>你们的对话记录，存在本机，可以随时清空</li>
          </ul>
        </section>
        <section>
          <h3>不会用到</h3>
          <ul>
            <li>你写的原文：提取语气后就丢弃，不保存</li>
            <li>探索里的回答和遗憾程度</li>
            <li>你和别人的往来信件</li>
          </ul>
          <p>它也不会替你答应任何事，不会自称是你本人。</p>
        </section>
      </div>

      <fieldset>
        <legend>谁能和它聊</legend>
        <RadioGroup value={audience} onChange={setAudience}>
        {Object.entries(AUDIENCE).map(([key, label]) => (
          <label key={key} className="twin-check">
            <Radio value={key} />
            {label}
          </label>
        ))}
        </RadioGroup>
      </fieldset>

      <fieldset>
        <legend>可以谈哪些话题</legend>
        <p className="twin-hint">没有选的话题，它会直接说不谈。</p>
        <div className="twin-topics">
          {meta.needs.map(({ key, label }) => (
            <label key={key} className="twin-check">
              <Checkbox
                checked={topics.includes(key)}
                onChange={(on) => setTopics(on ? [...topics, key] : topics.filter((t) => t !== key))}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>你平时怎么说话</legend>
        <p className="twin-hint">写 1 到 5 段。只在本机提取语气特征，不保存原文。演示时请用虚构内容。</p>
        <div className="twin-samples">
          {samples.map((sample, i) => (
            <Field key={i} label={`第 ${i + 1} 段`}>
              <TextArea
                rows={2}
                maxLength={1000}
                value={sample}
                onChange={(e) => setSamples(samples.with(i, e.target.value))}
              />
            </Field>
          ))}
        </div>
        <div className="twin-actions">
          <Button onClick={() => setSamples(FICTIONAL_SAMPLES)}>填入虚构样例</Button>
          {samples.length < MAX_SAMPLES && <Button onClick={() => setSamples([...samples, ""])}>再加一段</Button>}
        </div>
      </fieldset>

      <label className="twin-check twin-agree">
        <Checkbox checked={agreed} onChange={setAgreed} />
        我明白它只是模拟、不是我本人，同意按上面的范围使用我的语气。我可以随时撤回。
      </label>

      {error && <ErrorNote error={error} />}
      <div className="twin-actions">
        <Button type="submit" variant="primary" busy={busy} disabled={missing.length > 0}>
          同意并开启
        </Button>
        {onCancel && <Button onClick={onCancel}>取消</Button>}
        {missing.length > 0 && <span className="twin-hint">还需要：{missing.join("、")}</span>}
      </div>
    </form>
  );
}

/* ---------- 已连接的人的数字人 ---------- */

function Others({ twins, connections }) {
  return (
    <section>
      <h2>已连接的人</h2>
      {twins.length ? (
        <ul className="twin-others">
          {twins.map(({ owner, can_chat, reason }) => (
            <li key={owner.id}>
              <Avatar user={owner} size={48} />
              <div>
                <strong>{owner.display_name}</strong>
                <p>{reason}</p>
              </div>
              <p className="twin-links">
                {can_chat && <a href={`#/twin/${owner.id}`}>和 TA 的模拟数字人聊聊</a>}
                <DirectLink connection={connections.find((c) => c.other.id === owner.id)} />
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="twin-none">
          还没有。先在<a href="#/match">匹配</a>里遇到人，连接以后，TA 如果同意开放数字人，会出现在这里。
        </p>
      )}
    </section>
  );
}

function DirectLink({ connection }) {
  return connection ? <a href={`#/connections/${connection.id}`}>直接找本人</a> : null;
}

/* ---------- 对话 ---------- */

function TwinChat({ ownerId }) {
  const { bump, toast } = useApp();
  const [clearing, setClearing] = useState(false);
  useMood({ dawn: 0.46 });
  const { data, error, reload, setData } = useLoad(async () => {
    const [{ twins }, { connections }] = await Promise.all([api.twins(), api.connections()]);
    const twin = twins.find((t) => t.owner.id === ownerId) ?? null;
    const connection = connections.find((c) => c.other.id === ownerId) ?? null;
    const messages = twin?.can_chat ? (await api.twinMessages(ownerId)).messages : [];
    return { twin, connection, messages };
  }, [ownerId]);

  async function send(body) {
    try {
      const { message, reply } = await api.sendTwin(ownerId, body);
      setData((d) => ({ ...d, messages: [...d.messages, message, reply] }));
      pulse(0.9);
      bump();
    } catch (e) {
      // 对方可能刚撤回同意：重新读取，让页面显示原因。
      if (e.code === "consent_required") bump();
      throw e;
    }
  }

  async function clear() {
    try {
      await api.clearTwin(ownerId);
      setData((d) => ({ ...d, messages: [] }));
      bump();
      toast("对话已清空。");
    } catch (e) {
      toast(e.message, "error");
    }
    setClearing(false);
  }

  let body;
  if (!data) {
    body = error ? <ErrorNote error={error} onRetry={reload} /> : <Loading />;
  } else {
    const { twin, connection, messages } = data;
    const self = twin?.is_self;
    const name = twin?.owner.display_name ?? connection?.other.display_name;
    const connected = connection?.status === "accepted";
    body = (
      <>
        <PageHeader
          title={self ? "另一个自己" : name ? `${name} 的数字人` : "数字人"}
          lead={self ? "用你同意的语气回应。" : undefined}
        >
          {twin && <Avatar user={twin.owner} size={56} />}
        </PageHeader>

        {twin?.can_chat ? (
          <>
            <div className="twin-banner">
              <strong>模拟数字人 · 非本人</strong>
              <span>
                {self
                  ? "回复由本机模板拼出，不代表你的决定。"
                  : `回复由本机模板拼出。${name} 看不到这里的对话，它说的也不算 ${name} 的承诺。`}
              </span>
            </div>
            {!self && connected && (
              <p className="twin-direct">
                想确认什么，请
                <DirectLink connection={connection} />。
              </p>
            )}
            <Conversation
              label={self ? "和另一个自己的对话" : `和 ${name} 的模拟数字人的对话`}
              lines={messages.map((m) => ({
                id: m.id,
                mine: m.role === "user",
                body: m.body,
                at: m.created_at,
                tag: m.label,
              }))}
              name={self ? "另一个自己" : `${name} 的数字人`}
              empty={self ? "想到哪里，就从哪里说起。" : "可以聊 TA 授权的话题。"}
              onSend={send}
              inputLabel={self ? "对另一个自己说" : "对数字人说"}
            />
            {messages.length > 0 && (
              <div className="twin-clear">
                <Button onClick={() => setClearing(true)}>清空对话</Button>
              </div>
            )}
          </>
        ) : (
          <Unavailable twin={twin} connection={connection} connected={connected} onClear={() => setClearing(true)} />
        )}
        <Confirm
          open={clearing}
          danger
          title="清空这里的对话？"
          body="本机上的这段对话会被删除，不能恢复。"
          confirmLabel="清空"
          onConfirm={clear}
          onCancel={() => setClearing(false)}
        />
      </>
    );
  }

  return (
    <div className="twin-chat">
      <p className="twin-back">
        <a href="#/twin">全部数字人</a>
      </p>
      {body}
    </div>
  );
}

function Unavailable({ twin, connection, connected, onClear }) {
  const { navigate } = useApp();
  return (
    <div className="twin-unavailable">
      <Notice title="现在不能聊">
        {twin ? twin.reason : "你们现在没有连接。只有连接以后，并且本人同意开放，才能和 TA 的数字人聊。"}
      </Notice>
      <div className="twin-actions">
        {twin?.is_self ? (
          <>
            <Button variant="primary" onClick={() => navigate("/twin")}>
              去看看怎么开启
            </Button>
            {twin.consent.status === "revoked" && <Button onClick={onClear}>清空留下的对话</Button>}
          </>
        ) : connected ? (
          <Button variant="primary" onClick={() => navigate(`/connections/${connection.id}`)}>
            直接找本人
          </Button>
        ) : (
          <Button onClick={() => navigate("/connections")}>去看连接</Button>
        )}
      </div>
    </div>
  );
}
