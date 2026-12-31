import { Dialog } from "@base-ui/react/dialog";

// 铺满屏幕的一层。按 Esc 时调用 onClose，由调用方决定怎么收起；finalFocus 是收起后焦点去哪。
export function Overlay({ label, onClose, finalFocus, className, children, ...rest }) {
  return (
    <Dialog.Root open onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Popup {...rest} className={className} aria-label={label} finalFocus={finalFocus}>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
