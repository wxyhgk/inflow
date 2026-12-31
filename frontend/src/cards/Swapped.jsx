import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { glide, isStill } from "../motion/index.js";
import { useTheme } from "../themes/index.jsx";
import { avatarHue, Button, Overlay } from "../ui/index.js";
import { Card, CardBack } from "./Card.jsx";
import { apart } from "./cards.js";

// 换到的一刻：两张从两边滑来，擦身而过，对方那张翻过来落在眼前，我的那张垫在后面。
// 位置都是相对画面正中的像素和角度；快慢和弹性用主题的弹簧，半路改道时速度接得上。
const CROSS = 560; // 滑进来以后多少毫秒开始擦身
const LAND = 860;
const REST = {
  theirs: { x: 0, y: 0, rotate: -2, scale: 1 },
  mine: { x: 44, y: -84, rotate: 9, scale: 0.86 },
};
const DOTS = 18;

export function Swapped(props) {
  return (
    <Overlay className="cards-stage" label={`${props.entry.user.display_name} 的名片`} onClose={props.onClose}>
      <Scene {...props} />
    </Overlay>
  );
}

// 单独一层：等它挂到页面上，才量得到卡片的大小
function Scene({ entry, mine, play, onClose, onAll }) {
  const { theme } = useTheme();
  const [landed, setLanded] = useState(!play || isStill());
  const theirCard = useRef(null);
  const myCard = useRef(null);
  const flip = useRef(null);
  const dots = useRef(null);

  useLayoutEffect(() => {
    const { morph, grow } = theme.motion;
    const theirs = theirCard.current;
    const my = myCard.current;
    if (landed) {
      glide(theirs, REST.theirs);
      glide(my, REST.mine);
      glide(flip.current, { rotateY: 0 });
      return undefined;
    }
    const wide = theirs.offsetWidth;
    const far = innerWidth / 2 + wide;
    const side = Math.min(wide * 0.62, innerWidth / 2 - 24);
    glide(my, { x: [-far, -side], y: [60, 26], rotate: [-26, -7], scale: [1, 1] }, morph);
    glide(theirs, { x: [far, side], y: [-60, -26], rotate: [26, 7], scale: [1, 1] }, morph);
    glide(flip.current, { rotateY: [180, 180] });
    const cross = setTimeout(() => {
      glide(my, { x: side * 0.9, y: 66, rotate: 12, scale: 0.8 }, morph);
      glide(theirs, { x: -side * 0.5, y: -48, rotate: -13, scale: 1.12 }, morph);
      glide(flip.current, { rotateY: 0 }, morph);
    }, CROSS);
    const land = setTimeout(() => {
      glide(my, REST.mine, grow);
      glide(theirs, REST.theirs, grow);
      [...dots.current.children].forEach((dot, i) => {
        const angle = (i / DOTS) * Math.PI * 2 + (i % 3) * 0.2;
        const reach = wide * (0.62 + (i % 4) * 0.11);
        glide(dot, { x: [0, Math.cos(angle) * reach], y: [0, Math.sin(angle) * reach * 0.86], scale: [0, 1] }, grow);
      });
      setLanded(true);
    }, LAND);
    return () => {
      clearTimeout(cross);
      clearTimeout(land);
    };
    // 只在打开时演一遍
  }, []);

  const button = useRef(null);
  useEffect(() => {
    if (landed) button.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [landed]);

  const { user, text } = entry;
  const me = { ...mine.user, avatar_hue: apart(mine.user.avatar_hue, user.avatar_hue, avatarHue) };
  return (
    <div className="cards-scene" data-landed={landed}>
      <h2 className="cards-after">{play ? `和 ${user.display_name} 换到了` : `${user.display_name} 的名片`}</h2>
      <div className="cards-table">
        <div ref={dots} className="cards-dots" aria-hidden="true">
          {play && Array.from({ length: DOTS }, (_, i) => <i key={i} />)}
        </div>
        <div ref={myCard} className="cards-moving" aria-hidden="true">
          <Card user={me} text={mine.text} />
        </div>
        <div ref={theirCard} className="cards-moving" inert={!landed}>
          <div ref={flip} className="cards-flip">
            <Card user={user} text={text} copyable />
            <CardBack user={user} />
          </div>
        </div>
      </div>
      <div ref={button} className="cards-actions cards-after">
        <Button variant="primary" onClick={onClose}>
          收好
        </Button>
        <Button onClick={onAll}>全部名片</Button>
      </div>
    </div>
  );
}
