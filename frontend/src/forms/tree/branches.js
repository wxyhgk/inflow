import { clamp, mix, outBack } from "../../stage/draw.js";
import { chance } from "../scatter.js";

// 树干、枝条和叶子。新的一枝随 show.grow 从 0 长到 1。
export const branches = {
  id: "branches",
  draw(stage, g) {
    const { nodes, branches } = stage.layout;
    const { size, time, still, root, show, colors } = stage;
    const grown = show ? show.grow : 1;
    const fresh = show ? branches.at(-1) : null;
    const old = stage.before.nodes;
    const hidden = fresh && new Map(fresh.path.slice(1).map((node, i) => [node, (i + 1) / fresh.path.length]));
    g.lineCap = "round";
    g.strokeStyle = colors.line;
    nodes.forEach((node, index) => {
      if (node.parent < 0) return;
      const birth = hidden?.get(index);
      if (birth > grown) return;
      const r = old[index] ? mix(old[index].r, node.r, grown) : node.r * clamp((grown - birth) * 4);
      const [a, b] = [stage.at(nodes[node.parent]), stage.at(node)];
      g.lineWidth = Math.max(1.2, r * 2 * size);
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    });
    // 树根向两侧铺开
    const foot = nodes[0].r * size;
    g.fillStyle = colors.line;
    g.beginPath();
    g.moveTo(root.x - foot * 3.2, root.y + 6);
    g.quadraticCurveTo(root.x - foot * 0.9, root.y, root.x - foot * 0.8, root.y - foot * 3);
    g.lineTo(root.x + foot * 0.8, root.y - foot * 3);
    g.quadraticCurveTo(root.x + foot * 0.9, root.y, root.x + foot * 3.2, root.y + 6);
    g.fill();

    const [dark, middle, bright] = colors.leaves;
    nodes.forEach((node, index) => {
      if (node.y < 0.3 || node.r > 0.02) return;
      const birth = hidden?.get(index) ?? 0;
      const open = birth ? outBack(clamp((grown - birth - 0.1) * 3)) : 1;
      if (birth && grown < birth + 0.1) return;
      for (let k = 0; k < 2; k++) {
        const luck = chance(index * 7 + k * 3);
        if (luck < 0.24) continue;
        const spot = stage.at(node);
        const angle = -Math.PI / 2 + (k ? 1 : -1) * (0.5 + luck * 1.1) + Math.sin(time * 1.1 + index) * (still ? 0 : 0.1);
        const length = size * (0.02 + luck * 0.018) * open;
        g.save();
        g.translate(spot.x, spot.y);
        g.rotate(angle);
        g.fillStyle = luck > 0.86 ? bright : luck > 0.62 ? middle : dark;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(length * 0.45, -length * 0.42, length, 0);
        g.quadraticCurveTo(length * 0.45, length * 0.42, 0, 0);
        g.fill();
        g.restore();
      }
    });
  },
};
