import { STYLE } from "./style.js";

// 地图上的字，是形式的一层。远看一片地一块牌，写着是哪一类、有几件；走近了每栋楼写着是哪件事。邻岛的牌子一直在。
// 要形式的 layout 给 areas、stage 开了 signs 才画。画了哪些记在 stage.boards，点和指都按它来：
//   { x, y, w, h, area | item | neighbour }
const { sign } = STYLE;
const FEW = 8; // 平常这么几件以内，不分片，直接写名字
const cut = (text) => ([...text].length > sign.most ? `${[...text].slice(0, sign.most).join("")}…` : text);
const hits = (a, b) => a.x < b.x + b.w + 4 && b.x < a.x + a.w + 4 && a.y < b.y + b.h + 3 && b.y < a.y + a.h + 3;

// nameOf(area, stage) → { name, color, at 牌子在哪，不给就在那片地的上方 }；返回 null 就不写。few：这么几件以内不分片；big、most：楼在画面上有这么大（一格几个像素，电脑和手机各一个）才写名字，最多写几块
export const signs = (nameOf, { few = FEW, big = [0, 0], most = Infinity } = {}) => ({
  id: "signs",
  draw(stage, g) {
    stage.boards = [];
    if (!stage.signs) return;
    const alpha = 1 - (stage.away ?? 0);
    if (stage.show || stage.holding || alpha < 0.02) return;
    const { items, layout, taken, w, h, wide } = stage;
    const boards = stage.boards;
    const close = !stage.space && (stage.near || items.length <= few);

    // 摆得下才摆；给了 tries 就上下挪一挪再试
    const put = (text, x, y, size, more, tries = [0]) => {
      g.font = `600 ${size}px ${stage.font}`;
      const long = (g.measureText?.(text)?.width ?? text.length * size) + size * (more.dot === undefined ? 1.2 : 2.1);
      const tall = size * 1.75;
      for (const move of tries) {
        const box = { x: Math.min(w - long - 6, Math.max(6, x - long / 2)), y: y - tall / 2 + move * tall, w: long, h: tall, text, size, ...more };
        if (box.y < sign.top[+!wide] || box.y + tall > (taken?.foot ?? h) || x < -20 || x > w + 20) continue;
        if (taken && box.y < taken.bottom + 6 && (!wide || box.x < taken.right + 6)) continue;
        if (boards.some((other) => hits(box, other))) continue;
        boards.push(box);
        return;
      }
    };

    const spread = [0, -1, 1, -2, 2, -3, 3];
    for (const one of stage.harbour ?? []) {
      const at = one.at ? one.at(stage) : stage.camera.project([one.x, one.y, one.high]);
      if (!at) continue;
      put(`${one.name} · ${one.count} 件`, at.x, at.y, sign.area[+!wide], { neighbour: one, dot: one.color }, spread);
    }
    if (!close) {
      for (const area of [...(layout.areas ?? [])].sort((a, b) => b.count - a.count)) {
        const named = nameOf(area, stage);
        if (!named) continue;
        const { name, color } = named;
        const at = stage.camera.project(named.at ?? [area.x, area.y, 1.1]);
        put(`${name} · ${area.count}`, at.x, at.y, sign.area[+!wide], { area, dot: color }, spread);
      }
    } else {
      // 离画面中间近的先写
      const { x, y } = stage.middle;
      const list = items.slice(0, layout.spots.length).map((item, i) => ({ item, spot: layout.spots[i] }));
      const far = list.flatMap(({ item, spot }) => {
        const at = stage.at(spot);
        if (at.k < big[+!wide] || stage.form.hidden?.(spot, stage)) return [];
        return [{ item, x: at.x, y: at.y + at.k * 0.52 * spot.size, k: at.k, top: at.y - at.k * 0.3 * spot.size, d: Math.hypot(at.x - x, at.y - y) - (stage.hover === item.id ? 1e5 : 0) }];
      });
      // 同一件事做过好几次：只写一块，写上做了几次
      const times = new Map();
      for (const { item } of list) times.set(item.title, (times.get(item.title) ?? 0) + 1);
      // 球面上近处的楼会立在远处的牌子前面：盖得住楼的牌子就不写
      const covers = layout.ball ? (one) => far.some((o) => o.k > one.k * 1.05 && Math.hypot(o.x - one.x, o.top - one.y) < o.k * 0.55) : () => false;
      for (const { item, ...one } of far.sort((a, b) => a.d - b.d)) {
        if (!item.title || boards.some((b) => b.item?.title === item.title) || covers(one)) continue;
        if (boards.length >= most) break;
        const n = times.get(item.title);
        put(cut(item.title) + (n > 1 ? ` × ${n}` : ""), one.x, one.y, sign.title[+!wide], { item, open: item.done === false });
      }
    }

    g.textBaseline = "middle";
    g.textAlign = "left";
    for (const box of boards) {
      const on = stage.pointed === box.area?.land && box.area;
      g.globalAlpha = alpha * (box.open ? 0.78 : 0.94);
      g.fillStyle = on ? sign.on : sign.fill;
      g.beginPath();
      g.roundRect(box.x, box.y, box.w, box.h, box.h / 2);
      g.fill();
      g.globalAlpha = alpha;
      let from = box.x + box.size * 0.6;
      if (box.dot !== undefined) {
        g.fillStyle = `#${box.dot.toString(16).padStart(6, "0")}`;
        g.beginPath();
        g.arc(from + box.size * 0.3, box.y + box.h / 2, box.size * 0.34, 0, 7);
        g.fill();
        from += box.size * 0.9;
      }
      g.font = `600 ${box.size}px ${stage.font}`;
      g.fillStyle = sign.ink;
      g.fillText(box.text, from, box.y + box.h / 2 + 0.5);
    }
    g.globalAlpha = 1;
  },
});

export const boardAt = (boards = [], x, y) => boards.find((b) => x >= b.x - 3 && x <= b.x + b.w + 3 && y >= b.y - 5 && y <= b.y + b.h + 5) ?? null;
