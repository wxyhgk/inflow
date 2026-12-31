import { Popover as Base } from "@base-ui/react/popover";

// 点一下，从按钮旁边弹出一小块内容。className 是按钮的样式。
export function Popover({ label, trigger, className, open, onOpenChange, children }) {
  return (
    <Base.Root open={open} onOpenChange={onOpenChange}>
      <Base.Trigger className={className}>{trigger}</Base.Trigger>
      <Base.Portal>
        <Base.Positioner className="ui-popover-place" align="start" sideOffset={8} collisionPadding={16}>
          <Base.Popup className="ui-popover ui-pop" aria-label={label}>
            {children}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
