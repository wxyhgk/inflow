import { api } from "./api.js";
import { useApp, useLoad } from "../lib/app.jsx";
import { Avatar, Button, Empty, ErrorNote, List, Loading, Page, PageHeader, Row, SimTag } from "../ui/index.js";
import { isLive } from "../lib/person.js";
import { Slot } from "../lib/parts.jsx";
import { useMood } from "../lib/mood.js";
import "./conn.css";

const STATUS = {
  pending: "等对方回应",
  accepted: "已连接",
  declined: "对方婉拒了",
  closed: "已结束",
};
// 对方来打的招呼，等的是我
const INCOMING = { ...STATUS, pending: "和你打过招呼", declined: "你婉拒了" };
const DEEP_STATUS = { invited: "已邀请深度链接", active: "深度链接进行中" };

export default function ConnectionsView() {
  useMood({ dawn: 0.6, meet: 0.3, calm: 0.25 });
  const { navigate } = useApp();
  const { data, error, reload } = useLoad(api.connections);

  let content;
  if (!data) {
    content = error ? <ErrorNote error={error} onRetry={reload} /> : <Loading />;
  } else if (!data.connections.length) {
    content = (
      <Empty
        title="还没有连接"
        action={
          <Button variant="primary" onClick={() => navigate("/match")}>
            去看看匹配
          </Button>
        }
      >
        在匹配里遇到想认识的人，可以发起连接。对方同意以后，会出现在这里。
      </Empty>
    );
  } else {
    const current = data.connections.filter((c) => c.status === "accepted" || c.status === "pending");
    const past = data.connections.filter((c) => c.status === "declined" || c.status === "closed");
    content = (
      <>
        {current.length > 0 && <People title="现在" connections={current} />}
        {past.length > 0 && <People title="过去" connections={past} />}
      </>
    );
  }

  return (
    <Page>
      <PageHeader back={{ href: "#/tree", label: "主页" }} title="连接" />
      <Slot name="connections.top" />
      {content}
      <Slot name="connections.end" />
    </Page>
  );
}

function People({ title, connections }) {
  return (
    <section className="conn-people">
      <h2>{title}</h2>
      <List>
        {connections.map((connection) => {
          const { id, other, activity, need, status, deep_link_status } = connection;
          return (
            <Row
              key={id}
              href={`#/connections/${id}`}
              lead={<Avatar user={other} />}
              title={
                <>
                  {other.display_name} {!isLive(connection) && <SimTag>虚构人物</SimTag>}
                </>
              }
              note={activity ? `${activity.label} · ${need.label}` : "在现场遇见"}
              end={
                <>
                  <span data-status={status}>{(connection.incoming ? INCOMING : STATUS)[status]}</span>
                  {status === "accepted" && DEEP_STATUS[deep_link_status] && <span>{DEEP_STATUS[deep_link_status]}</span>}
                </>
              }
            />
          );
        })}
      </List>
    </section>
  );
}
