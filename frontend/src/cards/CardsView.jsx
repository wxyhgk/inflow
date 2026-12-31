import { useState } from "react";
import { useAction } from "../lib/action.js";
import { useApp } from "../lib/app.jsx";
import { useMood } from "../lib/mood.js";
import { Avatar, Button, Confirm, Empty, ErrorNote, Loading, PageHeader } from "../ui/index.js";
import { api } from "./api.js";
import { Card } from "./Card.jsx";
import { inState } from "./cards.js";
import { set, useCards, useSwap } from "./store.js";
import { Swap } from "./Swap.jsx";
import { WriteCard } from "./Writer.jsx";
import "./cards.css";

// 我的名片、想和我换的人、换到的名片
export default function CardsView() {
  useMood({ dawn: 0.7, meet: 0.4, calm: 0.25 });
  const { bump } = useApp();
  const { mine, people, error } = useCards();
  if (!people) return error ? <ErrorNote error={error} onRetry={bump} /> : <Loading />;
  const got = inState(people, "swapped");
  return (
    <div className="cards-page">
      <PageHeader title="名片" />
      <Mine mine={mine} />
      <Waiting title="想和你交换" entries={inState(people, "asking")} />
      <section>
        <h2>换到的</h2>
        {got.length ? (
          <ul className="cards-got">
            {got.map((entry) => (
              <Got key={entry.user.id} entry={entry} />
            ))}
          </ul>
        ) : (
          <Empty title="还没有">在「身边的人」里点「交换名片」，对方也点了，就会出现在这里。</Empty>
        )}
      </section>
      <Waiting title="还在等" entries={inState(people, "waiting")} />
    </div>
  );
}

function Mine({ mine }) {
  const { busy, error, run } = useAction();
  const [writing, setWriting] = useState(false);
  if (writing) {
    return (
      <section>
        <WriteCard
          user={mine.user}
          text={mine.text ?? ""}
          label="写好了"
          busy={Boolean(busy)}
          error={error}
          onCancel={() => setWriting(false)}
          onSubmit={(text) =>
            run("write", () => api.write(text), (next) => {
              set({ mine: next });
              setWriting(false);
            })
          }
        />
      </section>
    );
  }
  return (
    <section className="cards-mine">
      <Card user={mine.user} text={mine.text} />
      <div>
        <Button onClick={() => setWriting(true)}>{mine.text ? "改一改" : "写一句"}</Button>
        <p className="cards-quiet">只有和你换过的人看得到。改了，他们看到新的。</p>
      </div>
    </section>
  );
}

function Waiting({ title, entries }) {
  if (!entries.length) return null;
  return (
    <section>
      <h2>{title}</h2>
      <ul className="cards-waiting">
        {entries.map(({ user }) => (
          <li key={user.id}>
            <Avatar user={user} size={40} />
            <strong>{user.display_name}</strong>
            <Swap user={user} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Got({ entry: { user, text } }) {
  const { error, takeBack } = useSwap(user);
  const [asking, setAsking] = useState(false);
  return (
    <li>
      <Card user={user} text={text} copyable />
      <Button className="cards-small" aria-label={`收回给 ${user.display_name} 的名片`} onClick={() => setAsking(true)}>
        收回我的
      </Button>
      {error && <ErrorNote error={error} />}
      <Confirm
        open={asking}
        title={`收回给 ${user.display_name} 的名片？`}
        body="收回以后，你们都看不到对方的名片。想要可以再换一次。"
        confirmLabel="收回"
        onConfirm={() => takeBack().then(() => setAsking(false))}
        onCancel={() => setAsking(false)}
      />
    </li>
  );
}
