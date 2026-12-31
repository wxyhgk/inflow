import { place } from "../scatter.js";
import { threads } from "./threads.js";

const FIELD = { y: 0.56, rx: 0.43, ry: 0.4 };
const STEP = 0.026;

// 脉络：每件事是一处养分，活的菌丝自己找过去，把它们连成一张会呼吸的网。
// 连线的骨架是固定的（每件事连到离它最近、更早的那一件），菌丝在骨架附近游走。
function layout(count) {
  const nodes = [{ x: 0, y: 0, parent: -1 }];
  const tips = [0];
  const branches = [];
  const spots = [];
  let next = 1;
  for (let i = 0; i < count; i++) {
    const found = place(spots, next, FIELD);
    next = found.next;
    const { x, y } = found.spot;
    const from = tips.reduce((a, b) => (Math.hypot(nodes[a].x - x, nodes[a].y - y) <= Math.hypot(nodes[b].x - x, nodes[b].y - y) ? a : b));
    // 线带一点弧度，不是直尺画的
    const a = nodes[from];
    const steps = Math.max(2, Math.ceil(Math.hypot(x - a.x, y - a.y) / STEP));
    const bow = (i % 2 ? 1 : -1) * 0.16;
    const path = [from];
    for (let k = 1; k <= steps; k++) {
      const p = k / steps;
      const lean = Math.sin(p * Math.PI) * bow;
      path.push(nodes.push({ x: a.x + (x - a.x) * p - (y - a.y) * lean, y: a.y + (y - a.y) * p + (x - a.x) * lean, parent: path.at(-1) }) - 1);
    }
    const tip = path.at(-1);
    [nodes[tip].x, nodes[tip].y] = [x, y];
    tips.push(tip);
    spots.push(nodes[tip]);
    branches.push({ path, tip });
  }
  return { nodes, branches, spots };
}

function route({ nodes, branches }, index) {
  const path = [];
  for (let i = branches[index].tip; i >= 0; i = nodes[i].parent) path.push(nodes[i]);
  return path.reverse();
}

export default { id: "mycelium", name: "脉络", title: "做过的事，彼此相连", done: "连进脉络里了", layout, route, layers: [threads] };
