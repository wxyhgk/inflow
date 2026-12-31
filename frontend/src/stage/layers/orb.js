import { TAU } from "../draw.js";

// 按住说话的那团光：三层随声音起伏的轮廓，按住时把四周的光吸过来。
export const orb = {
  id: "orb",
  draw(stage, g) {
    const { gather, level, time, colors } = stage;
    const here = 1 - stage.away;
    if (here < 0.01) return;
    const { x, y } = stage.orb;
    if (stage.holding && !stage.still && stage.sparks.length < 700) {
      for (let i = 0; i < 9; i++) {
        const angle = Math.random() * TAU;
        const far = Math.max(stage.w, stage.h) * (0.25 + Math.random() * 0.4);
        stage.sparks.push({ x: x + Math.cos(angle) * far, y: y + Math.sin(angle) * far, vx: 0, vy: 0, life: 0, end: 2.2, home: true });
      }
    }
    const r = 30 + gather * 12 + level * 9;
    g.globalCompositeOperation = "lighter";
    const halo = r * (3 + gather * 3.2 + level * 0.8);
    g.globalAlpha = (0.5 + gather * 0.4) * here;
    g.drawImage(stage.glow, x - halo, y - halo, halo * 2, halo * 2);
    g.globalAlpha = here;
    g.lineWidth = 1.6;
    for (let k = 0; k < 3; k++) {
      const swell = (2 + gather * 7 + level * 13) * (1 - k * 0.22);
      g.beginPath();
      for (let i = 0; i <= 72; i++) {
        const angle = (i / 72) * TAU;
        const wave =
          Math.sin(angle * 3 + time * (1.7 + k * 0.5) + k * 2) * 0.5 +
          Math.sin(angle * 5 - time * (2.4 + k * 0.3)) * 0.32 +
          Math.sin(angle * 2 + time * 1.1 + k) * 0.4;
        const reach = r + 5 + k * 7 * (0.35 + gather) + wave * swell;
        g.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
      }
      g.closePath();
      g.strokeStyle = colors.waves[k];
      g.stroke();
    }
    g.globalCompositeOperation = "source-over";
    const core = g.createRadialGradient(x, y - r * 0.2, 0, x, y, r);
    colors.orb.forEach(([at, color]) => core.addColorStop(at, color));
    g.fillStyle = core;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    g.globalAlpha = 1;
  },
};
