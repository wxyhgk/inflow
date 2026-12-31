import { useState } from "react";
import { useAction } from "../lib/action.js";
import { useLoad } from "../lib/app.jsx";
import { Avatar, Button, ErrorNote, Input, List, Loading, Page, PageHeader, Row } from "../ui/index.js";
import { api } from "./api.js";
import { fits, KINDS, nameOf, search } from "./ties.js";
import "./ties.css";

// 后台：点几个人，定他们是什么关系。再点一次同样的人就是改。
export default function TiesView() {
  const { data, error, reload } = useLoad(api.all);
  const { busy, error: failed, run } = useAction();
  const [words, setWords] = useState("");
  const [picked, setPicked] = useState([]);
  if (!data) return error ? <ErrorNote error={error} onRetry={reload} /> : <Loading />;

  const here = picked.filter((id) => data.people.some((one) => one.id === id)); // 有人可能刚离开
  const found = search(data.people, words, here);
  const toggle = (id) => setPicked(here.includes(id) ? here.filter((one) => one !== id) : [...here, id]);
  const done = () => {
    setPicked([]);
    setWords("");
    reload();
  };

  return (
    <Page>
      <PageHeader back={{ href: "#/door", label: "后台" }} title="谁和谁" />
      <Input type="search" aria-label="搜名字" placeholder="搜名字" autoComplete="off" value={words} onChange={(e) => setWords(e.target.value)} />
      <ul className="ties-people" aria-label="选人">
        {found.map((one) => (
          <li key={one.id}>
            <Button variant="choice" aria-pressed={here.includes(one.id)} onClick={() => toggle(one.id)}>
              <Avatar user={one} size={32} />
              {one.display_name}
            </Button>
          </li>
        ))}
      </ul>
      {!found.length && <p>没有这个人。</p>}
      <div className="ties-kinds" role="group" aria-label="定成">
        {KINDS.map(({ kind, name }) => (
          <Button key={kind} busy={busy === kind} disabled={!fits(kind, here.length)} onClick={() => run(kind, () => api.set(kind, here), done)}>
            {name}
          </Button>
        ))}
      </div>
      {failed && <ErrorNote error={failed} />}
      {data.ties.length > 0 && (
        <List aria-label="定好的">
          {data.ties.map((tie) => {
            const names = tie.people.map((one) => one.display_name).join("、");
            return (
              <Row
                key={tie.id}
                title={names}
                note={nameOf(tie.kind)}
                end={
                  <Button variant="link" busy={busy === tie.id} aria-label={`去掉${nameOf(tie.kind)}：${names}`} onClick={() => run(tie.id, () => api.drop(tie.id), reload)}>
                    去掉
                  </Button>
                }
              />
            );
          })}
        </List>
      )}
    </Page>
  );
}
