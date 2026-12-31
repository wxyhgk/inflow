import { useEffect, useState } from "react";
import { Button, Slider } from "../ui/index.js";
import { api } from "./api.js";
import { Code } from "./Code.jsx";

// 加一块屏、调大小和高低、离开。左右上下在排列图上拖。
export function Arrange({ wall, id, act, leave, onClose, demo, restart }) {
  const mine = wall.devices.find((d) => d.id === id);
  const [mm, setMm] = useState(mine.mm);
  const [lift, setLift] = useState(mine.lift);
  // 拖动时马上发，但不必每一像素都发
  useEffect(() => {
    if (mm === mine.mm && lift === mine.lift) return undefined;
    const timer = setTimeout(() => act(api.adjustScreen(wall.code, id, { mm, lift })), 60);
    return () => clearTimeout(timer);
  }, [mm, lift]);

  return (
    <section className="wall-panel" aria-label="调整">
      <Code code={wall.code} demo={demo} />
      <Slider label="东西大小" min={0.08} max={0.4} step={0.001} dir="rtl" value={mm} onChange={setMm} />
      <Slider label="离桌面高度" min={0} max={250} step={1} value={lift} onChange={setLift} />
      <div className="wall-row">
        <Button onClick={leave}>离开</Button>
        {restart && <Button onClick={restart}>重来</Button>}
        {wall.arranging ? (
          <Button
            variant="primary"
            onClick={() => {
              onClose?.();
              act(api.arrangeWall(wall.code, false));
            }}
          >
            开始
          </Button>
        ) : (
          <Button variant="primary" onClick={onClose}>好了</Button>
        )}
      </div>
      {onClose && wall.arranging && <Button onClick={onClose}>收起</Button>}
    </section>
  );
}
