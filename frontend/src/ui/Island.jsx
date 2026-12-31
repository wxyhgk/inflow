import { useEffect } from "react";
import { Avatar } from "./Avatar.jsx";
import { Button } from "./Button.jsx";

const STAY = 10_000;

// 有人找你时，从屏幕顶上弹出来的一条，过一会儿自己收起。actions 代替「看看」。
export function Island({ user, children, actions, onOpen, onClose }) {
  useEffect(() => {
    const timer = setTimeout(onClose, STAY);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="ui-island">
      <Avatar user={user} size={36} />
      <span>{children}</span>
      {actions ?? (
        <Button
          onClick={() => {
            onClose();
            onOpen();
          }}
        >
          看看
        </Button>
      )}
    </div>
  );
}
