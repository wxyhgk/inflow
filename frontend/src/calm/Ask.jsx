import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { useApp } from "../lib/app.jsx";
import { keep, recall } from "../lib/keep.js";
import { Button, Confirm } from "../ui/index.js";
import { ASKED, dayOf, toAsk } from "./calm.js";
import "./calm.css";

// 打开主页时最多问一件，一天一次；显示出来就算问过。开始说话时收起来，不再接着问。
// 三个回答一样重，怎么选都可以。
export default function Ask({ items, year, busy, resting, onLit }) {
  const { me, bump, toast } = useApp();
  const [item, setItem] = useState(null);
  const [letting, setLetting] = useState(false);
  const [saving, setSaving] = useState(false);
  const first = useRef(true);

  useEffect(() => {
    if (!items || resting || !first.current) return;
    first.current = false;
    const found = toAsk({ items, year, who: me.id, asked: recall(ASKED) });
    if (!found) return;
    keep(ASKED, { who: me.id, day: dayOf(Date.now()) });
    setItem(found);
  }, [items, resting]);

  useEffect(() => {
    if (busy) setItem(null);
  }, [busy]);

  async function settle(work) {
    setSaving(true);
    try {
      await work();
      setItem(null);
      bump();
    } catch (failure) {
      toast(failure.message, "error");
    }
    setSaving(false);
    setLetting(false);
  }

  if (!item) return null;
  return (
    <section className="calm-ask" aria-label="问一句">
      <p>
        「{item.title}」
        <br />
        后来去做了吗？
      </p>
      <div>
        <Button
          busy={saving}
          onClick={() =>
            settle(async () => {
              onLit(item.id);
              await api.updateItem(item.id, { status: "done" });
            })
          }
        >
          做了
        </Button>
        <Button onClick={() => setItem(null)}>还没</Button>
        <Button onClick={() => setLetting(true)}>不做了</Button>
      </div>
      <Confirm
        open={letting}
        title={`放下「${item.title}」？`}
        body="不想做了也很好。它会从清单里拿掉，围绕它写过的回答也一起删掉，找不回来。"
        confirmLabel="放下"
        onConfirm={() => settle(() => api.deleteItem(item.id))}
        onCancel={() => setLetting(false)}
      />
    </section>
  );
}
