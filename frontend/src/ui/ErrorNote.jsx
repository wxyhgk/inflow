import { Button } from "./Button.jsx";

export function ErrorNote({ error, onRetry }) {
  return (
    <div className="ui-error" role="alert">
      <p>{error?.message || "出了点问题，请重试。"}</p>
      {onRetry && <Button onClick={() => onRetry()}>重试</Button>}
    </div>
  );
}
