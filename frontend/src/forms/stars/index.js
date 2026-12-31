import { doneThisYear } from "../items.js";
import { place } from "../scatter.js";
import { constellation } from "./constellation.js";

const SKY = { y: 0.6, rx: 0.5, ry: 0.38 };
const STEP = 0.03;

// 每件事是一颗星，连到离它最近、更早的那一颗。第一颗连着地平线上的起点。
function layout(count) {
  const nodes = [{ x: 0, y: 0, parent: -1 }];
  const branches = [];
  let next = 1;
  for (let i = 0; i < count; i++) {
    const found = place(nodes.slice(1), next, SKY);
    next = found.next;
    const far = (node) => Math.hypot(node.x - found.spot.x, node.y - found.spot.y);
    let parent = 0;
    for (let k = 1; k < nodes.length; k++) if (!parent || far(nodes[k]) < far(nodes[parent])) parent = k;
    const tip = nodes.push({ ...found.spot, parent }) - 1;
    branches.push({ path: [parent, tip], tip });
  }
  return { nodes, branches, spots: nodes.slice(1) };
}

function route({ nodes, branches }, index) {
  const stops = [];
  for (let i = branches[index].tip; i >= 0; i = nodes[i].parent) stops.unshift(nodes[i]);
  return stops.flatMap((to, i) => {
    if (!i) return [to];
    const from = stops[i - 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / STEP));
    return Array.from({ length: steps }, (_, k) => {
      const p = (k + 1) / steps;
      return { x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p };
    });
  });
}

export default {
  id: "stars",
  name: "星图",
  done: "亮在星图上了",
  grow: "松手",
  place: "星图上的星",
  tally: (year, done) => (done ? `${year} · ${done} 颗星` : "还空着"),
  pick: doneThisYear,
  layout,
  route,
  layers: [constellation],
};
