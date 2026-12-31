import { useEffect } from "react";
import { ErrorBoundary, Sheet } from "../ui/index.js";
import "./device.css";
import StopWatch from "./StopWatch.jsx";

const WIDE = "(min-width: 1080px)";

// 平时是右上角的一枚圆屏，点开是一个抽屉
export default function DevicePanel({ route, open, setOpen }) {
  // 窄屏时面板盖住主内容，换页后收起，让使用者看到新页面。
  useEffect(() => {
    if (!window.matchMedia(WIDE).matches) setOpen(false);
  }, [route, setOpen]);

  return (
    <aside className="app-device" aria-label="StopWatch 模拟设备" data-open={open}>
      <Sheet
        id="app-device-body"
        className="app-device-body"
        label="StopWatch 模拟设备"
        open={open}
        setOpen={setOpen}
        toggleProps={{
          className: open ? "app-device-toggle ui-button ui-button-quiet" : "app-device-toggle",
          "aria-label": open ? "收起 StopWatch 模拟设备" : "打开 StopWatch 模拟设备",
        }}
        toggle={
          <>
            <span className="app-device-orb" aria-hidden="true" />
            <span className="app-device-name">{open ? "收起" : "StopWatch"}</span>
          </>
        }
      >
        <ErrorBoundary name="模拟设备">
          <StopWatch />
        </ErrorBoundary>
      </Sheet>
    </aside>
  );
}
