import { mix, TAU } from "../../stage/draw.js";
import { chance } from "../scatter.js";

const DUST = 90;

// 背景里的小星，和把每件事连起来的线。新的一条线随 show.grow 伸过去。
export const constellation = {
  id: "constellation",
  draw(stage, g) {
    const { nodes } = stage.layout;
    const { w, root, time, still, show, colors } = stage;
    g.fillStyle = colors.word;
    for (let i = 0; i < DUST; i++) {
      const twinkle = still ? 0.6 : 0.6 + 0.4 * Math.sin(time * (0.5 + chance(i * 5)) + i);
      g.globalAlpha = twinkle * (0.12 + chance(i * 3 + 1) * 0.4);
      g.beginPath();
      g.arc(chance(i * 7 + 2) * w, chance(i * 11 + 4) * root.y * 0.92, 0.6 + chance(i * 13) * 0.9, 0, TAU);
      g.fill();
    }
    g.strokeStyle = colors.ring;
    g.lineWidth = 1.2;
    g.globalAlpha = 0.45;
    // 起点到第一颗星的那一段不画，星座不必连着地面
    nodes.forEach((node, index) => {
      if (node.parent < 1) return;
      const reach = show && index === nodes.length - 1 ? show.grow : 1;
      const [a, b] = [stage.at(nodes[node.parent]), stage.at(node)];
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(mix(a.x, b.x, reach), mix(a.y, b.y, reach));
      g.stroke();
    });
    g.globalAlpha = 1;
  },
};
