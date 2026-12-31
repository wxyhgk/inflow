import { useEffect, useState } from "react";
import { Button } from "../ui/index.js";
import { api } from "./api.js";
import { Sign } from "./Signs.jsx";
import { lastLeft } from "./useWall.js";

export const EVERY = 2000; // 有没有自己或熟人开着的拼屏，几秒看一次

export function useNearby() {
  const [near, setNear] = useState([]);
  useEffect(() => {
    let live = true;
    const look = () => document.hidden || api.nearbyWalls().then(({ walls }) => live && setNear(walls), () => {});
    look();
    const timer = setInterval(look, EVERY);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
  return near;
}

// 在别的页面上：自己的另一块屏正开着拼屏，点一下就过去。刚从那儿离开的不再提。
export default function Nearby({ quiet }) {
  const own = useNearby().find((wall) => wall.mine && wall.code !== lastLeft()?.code);
  if (!own || quiet) return null;
  return (
    <Button className="wall-invite" href="#/wall">
      <Sign id={own.show} />
      和我的另一块屏拼在一起
    </Button>
  );
}
