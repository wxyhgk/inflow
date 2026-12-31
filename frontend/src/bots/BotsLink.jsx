import { useEffect, useState } from "react";
import { api } from "./api.js";

// 首页「按住说」那一行：机器人开着才有，点开就是两张码。
export default function BotsLink() {
  const [names, setNames] = useState("");

  useEffect(() => {
    let gone = false;
    api.platforms().then((all) => gone || setNames(all.map(({ label }) => label).join(" · ")), () => {});
    return () => {
      gone = true;
    };
  }, []);

  return names && <a href="#/bots">{names}</a>;
}
