import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useState } from "react";
import { Button } from "./Button.jsx";

// onConfirm 可以返回 Promise，完成前按钮保持忙碌。是否关闭由调用方的 open 决定。
export function Confirm({ open, title, body, confirmLabel = "确定", onConfirm, onCancel, danger = false }) {
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => !next && !busy && onCancel()}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="ui-scrim" />
        <AlertDialog.Popup className="ui-confirm ui-pop">
          <AlertDialog.Title>{title}</AlertDialog.Title>
          {body && (
            <AlertDialog.Description className="ui-confirm-body" render={<div />}>
              {body}
            </AlertDialog.Description>
          )}
          <div className="ui-confirm-actions">
            <Button onClick={onCancel} disabled={busy}>
              取消
            </Button>
            <Button variant={danger ? "danger" : "primary"} busy={busy} onClick={confirm}>
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
