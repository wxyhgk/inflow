// 画面里每件事旁边的小圆点：谁的。一层普通的画面，哪种形式都能用。
// people 是 Map：编号 → { fill, ink, letter }，颜色由页面从头像上取。
export const badges = (people) => ({
  id: "badges",
  draw(stage, g) {
    stage.items.forEach((item, index) => {
      const who = people.get(item.by);
      if (!who || index >= stage.layout.spots.length) return;
      const at = stage.lampAt(index);
      if (at.hidden) return;
      const r = Math.min(13, Math.max(5, at.r * 0.6));
      const x = at.x + at.r * 0.72;
      const y = at.y - at.r * 0.72;
      g.fillStyle = who.ink;
      g.beginPath();
      g.arc(x, y, r + 1.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = who.fill;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      if (r < 7) return;
      g.fillStyle = who.ink;
      g.font = `600 ${Math.round(r * 1.1)}px ${stage.font}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(who.letter, x, y + 0.5);
    });
  },
});
