import { useEffect, useState } from "react";
import { Button, ErrorNote, Field, Input } from "../ui/index.js";
import { TINTS } from "./clay/colors.js";
import { useNearby } from "./Nearby.jsx";
import { Shelf } from "./Shelf.jsx";
import { SHOWS, showOf } from "./shows/index.js";
import { Sign } from "./Signs.jsx";
import { lastLeft } from "./useWall.js";

// 进来以前：自己的另一块屏已经开了就直接进去；选一种玩法就开了；熟人开的点一下；别人的输四位数或扫码。
export function Door({ enter, error }) {
  const [code, setCode] = useState("");
  const near = useNearby();
  const own = near.find((wall) => wall.mine && wall.code !== lastLeft()?.code);
  useEffect(() => {
    if (own && !error) enter(own.code);
  }, [own?.code]);

  return (
    <main className="wall-door">
      <h1>放在一起</h1>
      {near.map((wall) => (
        <Button key={wall.code} variant="primary" className="wall-near" onClick={() => enter(wall.code)}>
          <Sign id={wall.show} />
          进来
          <span className="wall-dots" aria-label={`${showOf(wall.show).name}，已经有 ${wall.tints.length} 块屏`}>
            {wall.tints.map((tint) => (
              <i key={tint} style={{ background: TINTS[tint % TINTS.length] }} />
            ))}
          </span>
        </Button>
      ))}
      {!near.length && <Button variant="primary" className="wall-near" onClick={() => enter()}>开一个</Button>}
      <div className="wall-tiles" role="group" aria-label="一起玩什么">
        {SHOWS.map(({ id, name }) => (
          <Button key={id} className="wall-tile" onClick={() => enter(null, id)}>
            <Sign id={id} />
            {name}
          </Button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (/^\d{4}$/.test(code)) enter(code);
        }}
      >
        <Field label="另一块屏上的四位数">
          <Input
            inputMode="numeric" autoComplete="off" maxLength={4} value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          />
        </Field>
        <Button type="submit" disabled={code.length !== 4}>加入</Button>
      </form>
      {error && <ErrorNote error={error} />}
      <Shelf />
      <a href="#/tree">返回</a>
    </main>
  );
}
