import { useState } from "react";
import { api } from "../lib/api.js";
import { useApp } from "../lib/app.jsx";
import { Button } from "../ui/index.js";

// 点开一件没做成的事：从它开始聊
export default function Begin({ item }) {
  const { bump, navigate, toast } = useApp();
  const [busy, setBusy] = useState(false);

  async function begin() {
    setBusy(true);
    try {
      const { id } = await api.startExploration(item.id);
      bump();
      navigate(`/explore/${id}`);
    } catch (error) {
      toast(error.message, "error");
      setBusy(false);
    }
  }

  return (
    <Button busy={busy} onClick={begin}>
      聊聊它
    </Button>
  );
}
