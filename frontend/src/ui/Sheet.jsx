import { Dialog } from "@base-ui/react/dialog";
import { useRef } from "react";

// 停在屏幕边上的抽屉：打开时不挡住页面其它部分，关上时内容仍然保留。
// 不用可滑动的 Drawer，因为里面的设备自己要接左右滑动。
export function Sheet({ id, open, setOpen, label, className, toggle, toggleProps, children }) {
  const button = useRef(null);
  const place = useRef(null);
  return (
    <div ref={place}>
      <button
        {...toggleProps}
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {toggle}
      </button>
      <Dialog.Root open={open} onOpenChange={setOpen} modal={false} disablePointerDismissal>
        <Dialog.Portal container={place} keepMounted>
          <Dialog.Popup id={id} className={className} aria-label={label} initialFocus={false} finalFocus={button}>
            {children}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
