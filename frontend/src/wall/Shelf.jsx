import { useEffect, useRef, useState } from "react";
import { iconImage } from "../icons/art.js";
import { useTheme } from "../themes/index.jsx";
import { flag, lunchbox, studio } from "./clay/studio.js";
import { shelf } from "./shelf.js";

const [WIDE, TALL, DENSE] = [31, 36, 6]; // 毫米，和一毫米几个像素点

function Kept({ kind, icon, tint }) {
  const canvas = useRef(null);
  const { theme } = useTheme();
  useEffect(() => {
    let live = true;
    const paint = (image) => {
      if (!live) return;
      const g = canvas.current.getContext("2d");
      const art = studio(DENSE, new Map(image ? [[icon, image]] : []));
      g.setTransform(DENSE, 0, 0, DENSE, 0, 0);
      g.clearRect(0, 0, WIDE, TALL);
      if (kind === "guest") art.person(g, tint, 13, 29, 1.25);
      else if (kind === "box") {
        lunchbox(g, 13, 31, tint, 1.05, 1);
        art.thing(g, icon, tint, 13, 20, 0.62);
      } else {
        art.thing(g, icon, tint, 11.5, 30, 0.9);
        flag(g, 21, 30, tint, 0.9);
      }
    };
    paint();
    if (icon) iconImage(icon, theme).then(paint, () => {});
    return () => (live = false);
  }, [kind, icon, tint, theme]);
  return <canvas ref={canvas} width={WIDE * DENSE} height={TALL * DENSE} />;
}

// 见过的人留下的小楼、小人和打包盒，摆成一排
export function Shelf() {
  const [things] = useState(shelf);
  if (!things.length) return null;
  return (
    <ul className="wall-shelf" aria-label={`大家留下的 ${things.length} 件东西`}>
      {things.map((thing, i) => (
        <li key={i} style={{ "--n": i }}>
          <Kept {...thing} />
        </li>
      ))}
    </ul>
  );
}
