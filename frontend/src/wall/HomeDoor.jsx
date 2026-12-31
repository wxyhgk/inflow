import { Button } from "../ui/index.js";
import "./wall.css";

// 首页「换个样子」旁边：就在这一页里进去，不另开网页。
export default function HomeDoor() {
  return <Button href="#/shows" className="wall-beside">拼屏</Button>;
}
