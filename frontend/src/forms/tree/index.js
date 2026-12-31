import { doneThisYear } from "../items.js";
import { branches } from "./branches.js";
import { growTree } from "./growth.js";

export default {
  id: "tree",
  name: "小树",
  done: "长在树上了",
  grow: "松手",
  place: "小树上的灯",
  tally: (year, done) => (done ? `${year} · ${done} 盏灯` : "还空着"),
  pick: doneThisYear,
  layout: growTree,
  route({ nodes, branches }, index) {
    const path = [];
    for (let i = branches[index].tip; i >= 0; i = nodes[i].parent) path.push(nodes[i]);
    return path.reverse();
  },
  layers: [branches],
  sway: (point, time) => Math.sin(time * 0.7 + point.y * 2.4) * 0.011 * Math.max(0, point.y) ** 1.6,
  hang: 0.022,
};
