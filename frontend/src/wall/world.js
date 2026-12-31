// 拼起来的世界，单位都是毫米，原点在最左边那块屏的左下角、桌面的高度。
// 全是纯函数：同一个时刻，每块屏各自算出来的画面是同一个。
export const GAP = 14; // 两块屏之间的边框，人走过去会被挡住一下
export const SPEED = 0.042; // 小人每毫秒走多远
export const RIPPLE_SPEED = 300; // 涟漪每秒传多远
const LEAD = 30; // 从屏幕外面走进来

// 每块屏在世界里的位置。col、row 说谁挨着谁，这里按真实大小贴紧：
// 左右相邻的下沿对齐（再按各自离桌面多高错开），上下相邻的左右居中。没写格子就当成一排。
// x 是左边，lift 是下沿比桌面高多少。
export function layout(devices) {
  const slots = devices.map(({ id, width, height, mm, lift, col, row }, i) => ({
    id, x: 0, width: width * mm, height: height * mm, lift, mm, col: col ?? i, row: row ?? 0, own: lift,
  }));
  const at = (col, row) => slots.find((s) => s.col === col && s.row === row);
  const placed = new Set(slots.slice(0, 1));
  for (const from of placed) {
    for (const [right, down] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const s = at(from.col + right, from.row + down);
      if (!s || placed.has(s)) continue;
      const known = (c, r) => [at(s.col + c, s.row + r)].find((q) => placed.has(q));
      const [left, next, above, under] = [known(-1, 0), known(1, 0), known(0, -1), known(0, 1)];
      s.x = left ? left.x + left.width + GAP : next ? next.x - GAP - s.width : (above ?? under).x + ((above ?? under).width - s.width) / 2;
      s.lift = above ? above.lift - GAP - s.height : under ? under.lift + under.height + GAP : (left ?? next).lift + s.own - (left ?? next).own;
      // 大小差得多的几块绕成一圈时可能撞上，往远处让一让
      const away = above || !(under || from.row > s.row) ? -1 : 1;
      for (const q of [...placed, ...placed]) {
        const hit = s.x < q.x + q.width && q.x < s.x + s.width && s.lift < q.lift + q.height && q.lift < s.lift + s.height;
        if (hit && q.row === s.row) s.x = q.col < s.col ? q.x + q.width + GAP : q.x - GAP - s.width;
        else if (hit) s.lift = away < 0 ? q.lift - GAP - s.height : q.lift + q.height + GAP;
      }
      placed.add(s);
    }
  }
  if (!slots.length) return { slots, width: 1 };
  const left = Math.min(...slots.map((s) => s.x));
  const lowest = slots.reduce((a, b) => (b.lift < a.lift ? b : a));
  const down = lowest.lift - lowest.own;
  for (const s of slots) [s.x, s.lift] = [s.x - left, s.lift - down];
  return { slots, width: Math.max(...slots.map((s) => s.x + s.width)) };
}

export function chance(seed, n) {
  let h = Math.imul(seed ^ (n * 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// 一道横跨所有屏幕的弧形地平线。
export function ground(x, width, seed) {
  const phase = chance(seed, 1) * 6.28;
  const arc = Math.sin(Math.PI * Math.min(1, Math.max(0, x / width)));
  return 24 + 20 * arc + 2 * Math.sin(x / 37 + phase) + 1.2 * Math.sin(x / 17 + phase * 2);
}

// 地方窄就少挂几盏，留最近的。
export function lampsIn(keys, width, seed) {
  const count = Math.min(keys.length, Math.max(1, Math.floor(width / 13)));
  return keys.slice(keys.length - count).map((key, i) => {
    const x = ((i + 0.5 + (chance(seed, i + 10) - 0.5) * 0.5) * width) / count;
    return { key, x, y: ground(x, width, seed) + 24 + chance(seed, i + 500) * 44, phase: chance(seed, i + 900) * 6.28 };
  });
}

export function walker(t, epoch, width) {
  const walked = Math.max(0, t - epoch) * SPEED;
  return { x: (walked % (width + LEAD * 2)) - LEAD, walked };
}

// 小人走过时灯亮起来，然后慢慢暗下去，但不会回到没亮过的样子。
export function glow(t, epoch, width, x) {
  const past = Math.max(0, t - epoch) * SPEED - LEAD - x;
  if (past < 0) return 0;
  const since = (past % (width + LEAD * 2)) / SPEED;
  const kept = past >= width + LEAD * 2 ? 0.4 : 0;
  return Math.max(kept, Math.min(1, since / 260) * (0.4 + 0.6 * Math.exp(-since / 7000)));
}

// 点一下传开的涟漪：到了哪里，哪里就 Q 弹一下。返回往上多少毫米。
export function bounce(t, ripple, x) {
  if (!ripple) return 0;
  const u = (t - ripple.at) / 1000 - Math.abs(x - ripple.x) / RIPPLE_SPEED;
  return u <= 0 || u > 2.4 ? 0 : 6 * Math.exp(-u * 2.6) * Math.sin(u * 13);
}
