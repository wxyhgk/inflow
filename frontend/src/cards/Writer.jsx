import { useState } from "react";
import { useApp } from "../lib/app.jsx";
import { Button, ErrorNote, Overlay, TextArea } from "../ui/index.js";
import { Card } from "./Card.jsx";
import { MOST } from "./cards.js";
import { set, useSwap } from "./store.js";

// 直接写在自己的名片上。submit(text) 之后由外面决定收起。
export function WriteCard({ user, text = "", label, busy, error, onSubmit, onCancel }) {
  const [draft, setDraft] = useState(text);
  return (
    <form
      className="cards-write"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) onSubmit(draft.trim());
      }}
    >
      <Card user={user}>
        <TextArea
          autoFocus
          aria-label="写在我的名片上（选填）"
          placeholder="微信号、电话，随便写一句"
          rows={3}
          maxLength={MOST}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            e.currentTarget.form.requestSubmit();
          }}
        />
      </Card>
      {error && <ErrorNote error={error} />}
      <div className="cards-actions">
        <Button onClick={onCancel}>先不了</Button>
        <Button type="submit" variant="primary" busy={busy}>
          {draft.trim() ? label : "只给名字"}
        </Button>
      </div>
    </form>
  );
}

// 第一次交换，还没有名片：在眼前写一句，写完接着换
export function Writer({ user, me }) {
  const { toast } = useApp();
  const { busy, error, offer } = useSwap(user);
  const close = () => set({ writing: null });
  return (
    <Overlay className="cards-stage" label={`和 ${user.display_name} 交换名片`} onClose={close}>
      <h2>和 {user.display_name} 交换名片</h2>
      <WriteCard
        user={me}
        label="交换"
        busy={Boolean(busy)}
        error={error}
        onCancel={close}
        onSubmit={(text) =>
          offer(text, (entry) => {
            close();
            if (entry.state === "waiting") toast(`等 ${user.display_name} 也点「交换」。`);
          })
        }
      />
      <p className="cards-quiet">两边都点了，才看得到对方写的。</p>
    </Overlay>
  );
}
