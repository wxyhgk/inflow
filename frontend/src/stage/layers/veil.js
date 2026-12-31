// 说话和显影时，让后面的画面暗下去。
export const veil = {
  id: "veil",
  draw(stage, g) {
    const dark = Math.max((stage.show?.veil ?? 0) * 0.66, stage.gather * 0.6);
    if (dark <= 0.01) return;
    g.globalAlpha = dark;
    g.fillStyle = stage.colors.veil;
    g.fillRect(0, 0, stage.w, stage.h);
    g.globalAlpha = 1;
  },
};
