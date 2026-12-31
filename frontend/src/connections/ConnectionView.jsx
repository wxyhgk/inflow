import { useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { useAction } from "../lib/action.js";
import { useApp, useLoad } from "../lib/app.jsx";
import { Avatar, Back, Button, Confirm, Conversation, ErrorNote, Field, Loading, Notice, Page, PageHeader, Rings, SimTag, TextArea } from "../ui/index.js";
import { useRefocus } from "../lib/focus.js";
import { about, isLive } from "../lib/person.js";
import { useMood } from "../lib/mood.js";
import { Slot } from "../lib/parts.jsx";
import "./conn.css";

// 两个人越坦白，两团光越近；一起写下第一步时，它们重叠，天也亮了。
function skyFor(data) {
  if (data?.connection.status === "pending") return { dawn: 0.7, meet: 0.35 };
  if (data?.connection.status !== "accepted") return { dawn: 0.5 };
  const link = data.deepLink;
  if (!link || !["active", "ended"].includes(link.status)) return { dawn: 0.78, meet: 0.5 };
  if (link.first_step) return { dawn: 1, meet: 1 };
  return { dawn: 0.8 + 0.04 * link.layer, meet: [0.58, 0.7, 0.8, 0.9][link.layer - 1] };
}

export default function ConnectionView({ connectionId }) {
  const { data, error, reload, setData } = useLoad(async () => {
    const [connection, { messages }, { deep_link }] = await Promise.all([
      api.connection(connectionId),
      api.messages(connectionId),
      api.deepLink(connectionId),
    ]);
    return { connection, messages, deepLink: deep_link };
  }, [connectionId]);
  useMood(skyFor(data));
  const gone = error?.status === 404;

  return (
    <Page className="conn-page">
      {(!data || gone) && <Back href="#/connections">全部连接</Back>}
      {gone && <Notice title="这条连接已经不在了">对方可能离开了现场，写过的内容也一起删掉了。</Notice>}
      {error && !gone && <ErrorNote error={error} onRetry={reload} />}
      {!data && !error && <Loading />}
      {data && !gone && <ConnectionBody {...data} setData={setData} />}
    </Page>
  );
}

function ConnectionBody({ connection, messages, deepLink, setData }) {
  const { bump } = useApp();
  const { other, activity, need, status, incoming, twin_available } = connection;
  const live = isLive(connection);
  const focusRef = useRefocus(status);

  async function send(body) {
    const sent = await api.sendMessage(connection.id, body);
    const fresh = [sent.message, sent.simulated_reply].filter(Boolean); // 真人的回信要等他自己写
    setData((d) => ({ ...d, messages: [...d.messages.filter((m) => m.id < sent.message.id), ...fresh] }));
    bump();
  }

  const lines = messages.map((m) => ({
    id: m.id,
    mine: m.mine,
    body: m.body,
    at: m.created_at,
    tag: m.simulated ? "模拟回信" : null,
  }));

  return (
    <>
      <PageHeader
        back={{ href: "#/connections", label: "全部连接" }}
        title={other.display_name}
        lead={activity ? `你们都想「${activity.label}」，也都在意「${need.label}」。` : "你们在现场遇见。"}
      >
        {live && ["pending", "accepted"].includes(status) && <Slot name="connections.head" connection={connection} />}
      </PageHeader>
      {!live && (
        <div className="conn-bio">
          <Avatar user={other} />
          <p>{about(other)}</p>
        </div>
      )}

      <div className="conn-body" ref={focusRef} tabIndex={-1}>
        {status === "pending" && (incoming ? <Incoming connection={connection} /> : <Pending connection={connection} />)}
        {status === "declined" && incoming && (
          <Notice title={`你婉拒了 ${other.display_name} 的招呼`}>你们不能互相写信。</Notice>
        )}
        {status === "declined" && !incoming && (
          <Notice title={`${other.display_name} 婉拒了这次连接`}>
            <p>这不代表你说错了什么。这里不会再替你重复发起。</p>
            <p>
              {activity ? <a href="#/match">回到匹配</a> : <a href="#/tree">回到主页</a>}
            </p>
          </Notice>
        )}
        {status === "closed" && (
          <Notice title="这条连接已经结束">
            {messages.length ? "你们写过的话还留在这里，只能回看，不能再写。" : "你们没有互相写过信。"}
          </Notice>
        )}

        {(status === "accepted" || messages.length > 0) && (
          <section className="conn-chat">
            <div className="conn-section-head">
              <h2>写信</h2>
              {status === "accepted" && twin_available && <Slot name="connections.letters" other={other} />}
            </div>
            <Opening connection={connection} />
            <Conversation
              label={`和 ${other.display_name} 的往来`}
              lines={lines}
              name={other.display_name}
              empty="还没有人开口。可以从你为什么想做这件事说起。"
              onSend={status === "accepted" ? send : null}
              inputLabel={`写给 ${other.display_name}`}
              note={live ? null : "这里的回信是预先写好的，不会针对你写的内容。"}
            />
          </section>
        )}

        {(status === "accepted" || deepLink?.layers.some((l) => l.my_answer)) && (
          <DeepLink
            connection={connection}
            link={deepLink}
            onChange={(next) => setData((d) => ({ ...d, deepLink: next }))}
          />
        )}

        {status === "accepted" && live && <Slot name="connections.one" connection={connection} />}

        {status === "accepted" && <Leave connection={connection} />}
      </div>
    </>
  );
}

function Opening({ connection: { message, incoming, other } }) {
  if (!message) return null;
  return (
    <p className="conn-opening">
      {incoming ? `${other.display_name} 打招呼时说` : "你发起连接时说"}：<q>{message}</q>
    </p>
  );
}

function Steps({ first }) {
  return (
    <>
      <ol className="conn-steps">
        <li>{first}</li>
        <li>一起回答三个问题，一个比一个更靠近内心。你答完一题，才会看到 TA 的回答，TA 也一样。</li>
        <li>最后写下你们一起迈出的第一步。</li>
      </ol>
      <p>中途任何一方都可以结束，不需要说明理由。</p>
    </>
  );
}

function SimulatedAnswer({ name, busy, error, onAnswer }) {
  return (
    <div className="conn-simulate">
      <p>
        <SimTag>演示操作</SimTag> 真正使用时，要等 {name} 自己决定。这里由你替 TA 选一个结果。
      </p>
      <div className="conn-actions">
        <Button busy={busy === "accept"} onClick={() => onAnswer(true)}>
          模拟对方接受
        </Button>
        <Button busy={busy === "decline"} onClick={() => onAnswer(false)}>
          模拟对方婉拒
        </Button>
      </div>
      {error && <ErrorNote error={error} />}
    </div>
  );
}

// 只有收到的一方自己能回答。
function Answer({ busy, error, onAnswer }) {
  return (
    <>
      <div className="conn-actions">
        <Button variant="primary" busy={busy === "accept"} onClick={() => onAnswer(true)}>
          答应
        </Button>
        <Button busy={busy === "decline"} onClick={() => onAnswer(false)}>
          先不了
        </Button>
      </div>
      {error && <ErrorNote error={error} />}
    </>
  );
}

function Incoming({ connection }) {
  const { busy, error, run } = useAction();
  return (
    <section className="conn-pending">
      <h2>{connection.other.display_name} 和你打招呼</h2>
      <Opening connection={connection} />
      <p>答应以后，你们可以互相写信。</p>
      <Answer
        busy={busy}
        error={error}
        onAnswer={(accept) =>
          run(accept ? "accept" : "decline", () => api.answerConnection(connection.id, accept))
        }
      />
    </section>
  );
}

function Pending({ connection }) {
  const { other, message } = connection;
  const { busy, error, run } = useAction();
  const [leaving, setLeaving] = useState(false);
  return (
    <section className="conn-pending">
      <h2>等 {other.display_name} 回应</h2>
      {message ? <Opening connection={connection} /> : <p>你没有附上留言。</p>}
      {isLive(connection) ? (
        error && <ErrorNote error={error} />
      ) : (
        <SimulatedAnswer
          name={other.display_name}
          busy={busy}
          error={error}
          onAnswer={(accept) =>
            run(accept ? "accept" : "decline", () => api.simulateConnection(connection.id, accept))
          }
        />
      )}
      <div>
        <Button onClick={() => setLeaving(true)}>撤回请求</Button>
      </div>
      <Confirm
        open={leaving}
        title="撤回这次连接请求？"
        body={`撤回后，${other.display_name} 不能再接受它。以后可以重新发起。`}
        confirmLabel="撤回"
        onConfirm={() => run("close", () => api.closeConnection(connection.id)).then(() => setLeaving(false))}
        onCancel={() => setLeaving(false)}
      />
    </section>
  );
}

function Leave({ connection }) {
  const { other, deep_link_status, twin_available } = connection;
  const { error, run } = useAction();
  const [leaving, setLeaving] = useState(false);
  const deep = deep_link_status === "active" || deep_link_status === "invited";
  return (
    <footer className="conn-leave">
      <p>不想继续了，可以随时离开，不需要说明理由。</p>
      <Button variant="danger" onClick={() => setLeaving(true)}>
        结束连接
      </Button>
      {error && <ErrorNote error={error} />}
      <Confirm
        open={leaving}
        danger
        title={`结束和 ${other.display_name} 的连接？`}
        body={`你们不能再互相写信${deep ? "，深度链接也会一起结束" : ""}${twin_available ? "，你也不能再和 TA 的数字人聊" : ""}。写过的内容仍可以回看。`}
        confirmLabel="结束连接"
        onConfirm={() => run("close", () => api.closeConnection(connection.id)).then(() => setLeaving(false))}
        onCancel={() => setLeaving(false)}
      />
    </footer>
  );
}

/* ---------- 深度链接 ---------- */

function DeepLink({ connection, link, onChange }) {
  const { other } = connection;
  const { busy, error, run } = useAction();
  const [ending, setEnding] = useState(false);
  const status = link?.status;
  const live = isLive(connection);
  const asked = live && link?.incoming; // 是对方邀请的我
  const waiting = Boolean(link?.layers[link.layer - 1]?.my_answer); // 我答完了这一层，对方还没有
  const open = connection.status === "accepted";
  const focusRef = useRefocus(`${status}-${link?.layer}-${waiting}-${link?.first_step}`);
  const closeness = status === "active" || status === "ended" ? Math.min(link.layer - 1, 3) : 0;
  const answered = link?.layers.some((l) => l.my_answer);

  const invite = (label) => (
    <div className="conn-actions">
      <Button
        busy={busy === "invite"}
        onClick={() => run("invite", () => api.inviteDeep(connection.id), onChange)}
      >
        {label}
      </Button>
    </div>
  );

  return (
    <section className="conn-deep">
      <header className="conn-deep-head">
        <div ref={focusRef} tabIndex={-1}>
          <h2>深度链接</h2>
          <p>{open ? "留给你特别想沟通的那个人。" : "这次深度链接已经结束。"}</p>
        </div>
        <Rings closeness={closeness} className="conn-deep-rings" />
      </header>

      {open && (!link || status === "declined" || status === "ended") && (
        <>
          {status === "declined" && (
            <Notice title={asked ? "你这次没有答应" : `${other.display_name} 现在还不想聊得这么深`}>
              你们仍然可以照常写信。
            </Notice>
          )}
          {status === "ended" && <Notice title="上一次深度链接已经结束">写下的内容还留着，可以回看。</Notice>}
          <Steps first={`${other.display_name} 也同意，才会开始。`} />
          {invite(`邀请 ${other.display_name}`)}
        </>
      )}

      {open && status === "invited" && asked && (
        <>
          <Steps first={`${other.display_name} 邀请你聊得更深一点。你答应，才会开始。`} />
          <Answer
            busy={busy}
            onAnswer={(accept) =>
              run(accept ? "accept" : "decline", () => api.respondDeep(link.id, accept), onChange)
            }
          />
        </>
      )}

      {open && status === "invited" && !asked && <p>邀请已发出，等 {other.display_name} 同意。</p>}
      {open && status === "invited" && !live && (
        <SimulatedAnswer
          name={other.display_name}
          busy={busy}
          onAnswer={(accept) =>
            run(accept ? "accept" : "decline", () => api.simulateDeep(link.id, accept), onChange)
          }
        />
      )}

      {status === "active" && (
        <>
          <Layers link={link} live={live} waiting={waiting} name={other.display_name} onChange={onChange} />
          {link.layer > link.total_layers && <FirstStep link={link} live={live} name={other.display_name} onChange={onChange} />}
        </>
      )}

      {status === "ended" && answered && (
        <details className="conn-review">
          <summary>回看上一次写下的内容</summary>
          <Layers link={link} live={live} waiting={waiting} name={other.display_name} />
          {link.first_step && <p className="conn-first-step">{link.first_step}</p>}
        </details>
      )}

      {error && <ErrorNote error={error} />}

      {(status === "active" || (status === "invited" && !asked)) && (
        <div>
          <Button variant={status === "active" ? "danger" : "quiet"} onClick={() => setEnding(true)}>
            {status === "active" ? "结束深度链接" : "撤回邀请"}
          </Button>
        </div>
      )}
      <Confirm
        open={ending}
        danger={status === "active"}
        title={status === "active" ? "结束这次深度链接？" : "撤回这次邀请？"}
        body={
          status === "active"
            ? "已经写下的内容可以回看，但不能接着往下答。你们的连接还在，仍然可以写信。"
            : "你们的连接还在，以后可以重新邀请。"
        }
        confirmLabel={status === "active" ? "结束" : "撤回"}
        onConfirm={() => run("end", () => api.endDeep(link.id), onChange).then(() => setEnding(false))}
        onCancel={() => setEnding(false)}
      />
    </section>
  );
}

// 没有 onChange 时是回看：只列出答过的层。
function Layers({ link, live, waiting, name, onChange }) {
  const layers = onChange ? link.layers : link.layers.filter((l) => l.my_answer);
  // 答完一层后，焦点落在刚写下（或刚看到对方回答）的那一层。
  const justDone = useRefocus(`${link.layer}-${waiting}`);
  const last = waiting ? link.layer : link.layer - 1;
  return (
    <ol className="conn-layers">
      {layers.map((l) => (
        <li
          key={l.layer}
          ref={l.layer === last ? justDone : null}
          tabIndex={-1}
          data-state={l.my_answer ? "done" : l.layer === link.layer ? "now" : "later"}
        >
          <h3>
            <span>第 {l.layer} 层</span> {l.title}
          </h3>
          {l.my_answer ? (
            <>
              <p className="conn-prompt">{l.prompt}</p>
              <dl className="conn-answers">
                <div>
                  <dt>我</dt>
                  <dd>{l.my_answer}</dd>
                </div>
                <div>
                  <dt>
                    {name} {!live && <SimTag>模拟回答</SimTag>}
                  </dt>
                  <dd>{l.their_answer ?? <Unanswered open={Boolean(onChange)} />}</dd>
                </div>
              </dl>
            </>
          ) : l.layer === link.layer ? (
            <LayerForm link={link} layer={l} live={live} name={name} onChange={onChange} />
          ) : (
            <p className="conn-later">答完上一层，这里才会打开。</p>
          )}
        </li>
      ))}
    </ol>
  );
}

const Unanswered = ({ open }) => (
  <span className="conn-later">{open ? "等对方答完这一层，你们就能看到彼此写的。" : "还没有答到这一层。"}</span>
);

function LayerForm({ link, layer, live, name, onChange }) {
  const [answer, setAnswer] = useState("");
  const { busy, error, run } = useAction();
  const id = `conn-prompt-${layer.layer}`;
  return (
    <form
      className="conn-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (answer.trim()) run("answer", () => api.answerDeep(link.id, answer.trim()), onChange);
      }}
    >
      <label className="conn-prompt" htmlFor={id}>
        {layer.prompt}
      </label>
      <TextArea id={id} rows={3} maxLength={1000} value={answer} onChange={(e) => setAnswer(e.target.value)} />
      {error && <ErrorNote error={error} />}
      <div className="conn-actions">
        <Button type="submit" variant="primary" busy={Boolean(busy)} disabled={!answer.trim()}>
          {live ? "写好了" : `写好了，看看 ${name} 的回答`}
        </Button>
        <span className="conn-keys">提交后不能修改</span>
      </div>
    </form>
  );
}

function FirstStep({ link, live, name, onChange }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(link.first_step);
  const { busy, error, run } = useAction();

  if (link.first_step && !editing) {
    return (
      <div className="conn-together">
        <h3>一起迈出的第一步</h3>
        <p className="conn-first-step">{link.first_step}</p>
        <p>约个时间，见面吧。剩下的话，当面说。</p>
        <div className="conn-actions">
          <Button
            onClick={() => {
              setText(link.first_step); // 对方可能刚改过
              setEditing(true);
            }}
          >
            修改
          </Button>
          <span className="conn-keys">{live ? "你们两个人都看得到，也都能改。" : `这是你写下的约定，还需要和 ${name} 本人确认。`}</span>
        </div>
      </div>
    );
  }
  return (
    <form
      className="conn-together"
      onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim()) return;
        run("step", () => api.firstStep(link.id, text.trim()), (next) => {
          onChange(next);
          setEditing(false);
        });
      }}
    >
      <h3>一起迈出的第一步</h3>
      <Field label="你们打算先做哪一件小事？" hint="越小越好，最好这周就能做。">
        <TextArea
          rows={2}
          maxLength={1000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="比如：周六早上各自走到附近的高处，拍一张天亮的照片给对方。"
        />
      </Field>
      {error && <ErrorNote error={error} />}
      <div className="conn-actions">
        <Button type="submit" variant="primary" busy={Boolean(busy)} disabled={!text.trim()}>
          写下来
        </Button>
        {editing && <Button onClick={() => setEditing(false)}>取消</Button>}
      </div>
    </form>
  );
}
