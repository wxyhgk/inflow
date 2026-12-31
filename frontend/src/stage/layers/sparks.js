import { mix, span, TAU } from "../draw.js";

// 飞溅的光屑和一圈圈荡开的光。
export const sparks = {
  id: "sparks",
  draw(stage, g, dt) {
    const { colors } = stage;
    g.globalCompositeOperation = "lighter";
    g.strokeStyle = colors.spark;
    g.lineWidth = 1.6;
    stage.sparks = stage.sparks.filter((s) => {
      s.life += dt;
      if (s.life > s.end) return false;
      if (s.home) {
        const [dx, dy] = [stage.orb.x - s.x, stage.orb.y - s.y];
        const far = Math.hypot(dx, dy);
        if (far < 34 || !stage.holding) s.life = Math.max(s.life, s.end - 0.18);
        const pull = 5.5 / Math.max(0.4, far / 260);
        s.vx += (dx * pull - dy * 2.6) * dt;
        s.vy += (dy * pull + dx * 2.6) * dt;
        s.vx *= Math.exp(-dt * 2.4);
        s.vy *= Math.exp(-dt * 2.4);
      } else {
        s.vy += 130 * dt;
        s.vx *= Math.exp(-dt * 2);
        s.vy *= Math.exp(-dt * 1.6);
      }
      const [px, py] = [s.x, s.y];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      g.globalAlpha = Math.min(1, s.life * 4) * span(s.end - s.life, 0, 0.5);
      g.beginPath();
      g.moveTo(px - s.vx * 0.008, py - s.vy * 0.008);
      g.lineTo(s.x + 0.5, s.y + 0.5);
      g.stroke();
      return true;
    });
    g.strokeStyle = colors.ring;
    stage.rings = stage.rings.filter((ring) => {
      const p = (stage.time - ring.born) / 1.3;
      if (p >= 1) return false;
      const reach = ring.reach * (1 - (1 - p) ** 3);
      g.globalAlpha = (1 - p) ** 2 * 0.8;
      g.lineWidth = mix(3.5, 0.5, p);
      g.beginPath();
      g.ellipse(ring.x, ring.y, reach, reach * ring.flat, 0, 0, TAU);
      g.stroke();
      return true;
    });
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  },
};
