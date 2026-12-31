// 拼屏在浏览器里的替身：规则照 backend/app/services/{walls,places,shows}.py，只留演示用得到的。
// 几块「手机」是同一个页面里的几个小窗，共用最外层窗口里的这一份。
import * as rogue from "./rogue.js";
import seed from "./seed.json";

const SIDES = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const AFTER = 1100;
const AHEAD = 150;
const walls = new Map(); // 四位数 → 一面墙
const shows = new Map(); // 演示 → 四位数
const passes = new Map(); // 凭据 → 是谁
const now = () => Date.now();
const token = () => crypto.randomUUID().replaceAll("-", "").slice(0, 12);

export class Refused extends Error {
  constructor(status, code, message) {
    super(message);
    Object.assign(this, { status, code });
  }
}
const lost = (what) => new Refused(404, "not_found", `没有找到${what}。`);

function tidy(devices) {
  // 走掉一块以后，同一行往左靠拢，空行去掉
  const rows = [...new Set(devices.map((d) => d.row))].sort((a, b) => a - b);
  for (const d of devices) d.row = rows.indexOf(d.row);
  const cols = [...new Set(devices.map((d) => d.col))].sort((a, b) => a - b);
  for (const d of devices) d.col = cols.indexOf(d.col);
}
const inOrder = (wall) => [...wall.devices].sort((a, b) => a.row - b.row || a.col - b.col);

function view(wall) {
  const devices = inOrder(wall);
  const people = [...new Set(devices.map((d) => d.user))];
  const { code, seed: grain, epoch, lamps, arranging, ripple, show, host, spins, ordered } = wall;
  const { cells, seq, ...shown } = wall.game ?? {};
  const game = wall.game && shown;
  return {
    code, seed: grain, epoch, lamps, arranging, ripple, show, host, spins, ordered, game,
    devices: devices.map(({ user, hear, ...d }) => ({ ...d, who: people.indexOf(user) })),
  };
}
function tell(wall) {
  const text = JSON.stringify(view(wall));
  for (const d of wall.devices) for (const hear of d.hear) hear("wall", text);
  return view(wall);
}
function start(wall, wait) {
  Object.assign(wall, { arranging: false, epoch: now() + wait, ripple: null, spins: [], ordered: true });
  deal(wall);
}
// 五子棋：规则照 backend/app/services/five.py
function deal(wall) {
  const here = inOrder(wall);
  if (wall.show === "rogue") return void (wall.game = rogue.deal(here));
  if (wall.show !== "five") return void (wall.game = null);
  let sides = here.filter((d, i) => here.findIndex((o) => o.user === d.user) === i);
  if (sides.length < 2) sides = here;
  sides = sides.map(({ id, tint, thing }) => ({ id, tint, thing }));
  if (sides.length === 1) sides.push({ id: null, tint: (sides[0].tint + 1) % 8, thing: "sprout" });
  const old = wall.game ?? { rounds: -1, stones: [1] };
  const rounds = old.rounds + (old.stones.length ? 1 : 0);
  const turn = rounds % sides.length;
  wall.game = { sides: [...sides.slice(turn), ...sides.slice(0, turn)], stones: [], won: null, rounds };
}
function placeStone(game, { c, r, n }) {
  const { stones, sides } = game;
  if (game.won || n !== stones.length || stones.some((s) => s.c === c && s.r === r)) return;
  stones.push({ c, r, at: now() + AHEAD });
  const side = n % sides.length;
  const same = (x, y) => stones.some((s, i) => s.c === x && s.r === y && i % sides.length === side);
  for (const [right, down] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const line = [[c, r]];
    for (const way of [1, -1]) for (let k = way; same(c + right * k, r + down * k); k += way) line.push([c + right * k, r + down * k]);
    if (line.length >= 5) game.won = { side, cells: line.sort((a, b) => a[0] - b[0] || a[1] - b[1]), at: now() + AHEAD };
    if (game.won) return;
  }
}
function find(code) {
  const wall = walls.get(code);
  if (!wall) throw lost("拼屏，请核对四位数");
  return wall;
}
function own(wall, id) {
  const device = wall.devices.find((d) => d.id === id);
  if (!device) throw lost("设备");
  return device;
}
function put(wall, device, to, side) {
  const [right, down] = SIDES[side];
  let spot = [to.col + right, to.row + down];
  const first = spot;
  for (;;) {
    const there = wall.devices.find((d) => d !== device && d.col === spot[0] && d.row === spot[1] && !d.moved);
    if (!there) break;
    spot = [spot[0] + right, spot[1] + down];
    [there.col, there.row, there.moved] = [...spot, true];
  }
  for (const d of wall.devices) delete d.moved;
  [device.col, device.row] = first;
  tidy(wall.devices);
}
function enter(wall, user, { name, width, height, mm, lift = 0 }) {
  if (wall.devices.length >= 8) throw new Refused(409, "wall_full", "最多拼 8 块屏。");
  const taken = new Set(wall.devices.map((d) => d.tint));
  const device = { id: token(), name, width, height, mm, lift, tint: [0, 1, 2, 3, 4, 5, 6, 7].find((t) => !taken.has(t)), thing: null, called: null, col: 0, row: 0, user, hear: new Set() };
  const last = inOrder(wall).at(-1);
  wall.devices.push(device);
  if (last) put(wall, device, last, "right");
  else wall.host = device.id;
  if (wall.show !== "walk" && !wall.arranging) Object.assign(device, { thing: "sprout", called: now() });
  if (wall.show === "rogue" && wall.game) rogue.join(wall.game, device, now());
  else if (wall.game && !wall.game.stones.length) deal(wall);
  return device;
}
function open(user, screen, show, icons) {
  let code;
  do code = String(1000 + Math.floor(Math.random() * 9000));
  while (walls.has(code));
  const wall = { code, seed: Math.floor(Math.random() * 2 ** 31), epoch: now(), lamps: [...icons].reverse(), devices: [], arranging: true, ripple: null, show: show ?? "walk", ordered: false, host: "", spins: [] };
  walls.set(code, wall);
  return { wall, device: enter(wall, user, screen) };
}
const made = (wall, device, more) => ({ ...more, device_id: device.id, wall: tell(wall) });

// 同一批人，每个人做成过的事：演示人物照名单，自己照清单
const thingsOf = (user, mine) => (user.icons ? user.icons.map((icon, i) => ({ id: i + 1, icon })) : mine());

function enterShow(kind, { key, was, ...screen }, me, mine) {
  if (!Object.hasOwn(seed.casts, kind)) throw lost("这个演示");
  const [show, cast] = seed.casts[kind];
  let wall = walls.get(shows.get(kind));
  if (!wall?.devices.length) wall = null;
  const back = wall?.devices.find((d) => d.id === was && passes.get(key) === d.user);
  if (back) return made(wall, back, { key, name: back.user.name ?? back.user.display_name });
  const count = (name) => wall?.devices.filter((d) => d.user.name === name).length ?? 0;
  // 第一块屏是自己，带自己清单上做成的事；其余的是演示人物
  const self = !wall && mine().length > 0;
  const [name, icons] = self ? [me.display_name, mine().map((t) => t.icon)] : [...cast].sort((a, b) => count(a[0]) - count(b[0]))[0];
  const user = self ? me : wall?.devices.find((d) => d.user.name === name)?.user ?? { name, icons };
  let device;
  if (wall) device = enter(wall, user, screen);
  else ({ wall, device } = open(user, screen, show, icons));
  shows.set(kind, wall.code);
  // 头一件场上还没有的；演示人物每一场从不同的一件数起
  const from = self ? 0 : wall.seed % icons.length;
  const turned = [...icons.slice(from), ...icons.slice(0, from)];
  Object.assign(device, { thing: turned.find((icon) => !wall.devices.some((d) => d.thing === icon)) ?? turned[0], called: now() + AHEAD });
  const busy = kind === "rogue" ? wall.game?.moves && !wall.game.over : wall.game?.stones?.length && !wall.game.won;
  if (!busy) start(wall, AFTER); // 棋下到一半就不重来
  const pass = token();
  passes.set(pass, user);
  return made(wall, device, { key: pass, name });
}

// 收到 /walls 和 /shows 开头的请求。mine 给出自己清单上能放上去的事
export function handle(method, path, body, me, mine) {
  const pass = path.match(/^\/shows\/pass\/([^/]+)(\/.*)$/);
  const user = pass ? passes.get(pass[1]) : me;
  if (!user) throw new Refused(404, "show_over", "这一场已经散了，请重新打开。");
  const [, first, ...parts] = (pass?.[2] ?? path).split("/");
  if (first === "shows") return enterShow(parts[0], body, me, mine);
  if (parts[0] === "clock") return { now: now() };
  if (parts[0] === "nearby") return { walls: [] };
  if (!parts.length) {
    const { wall, device } = open(user, body, body.show, mine().map((t) => t.icon));
    return made(wall, device);
  }
  const wall = find(parts[0]);
  const [, what, id, act] = parts;
  if (what === "devices" && !id) {
    const back = wall.devices.find((d) => d.id === body.was);
    return made(wall, back ?? enter(wall, user, body));
  }
  if (what === "devices") {
    const device = own(wall, id);
    if (!act && method === "DELETE") {
      gone(wall, device);
      return null;
    }
    if (!act) for (const [name, value] of Object.entries(body)) if (value != null) device[name] = value;
    if (act === "mine") {
      const things = thingsOf(user, mine);
      return { things: things.filter((t, i) => things.findIndex((o) => o.icon === t.icon) === i).slice(0, 7) };
    }
    if (act === "step" || act === "pick") {
      if (wall.show !== "rogue" || !wall.game || wall.arranging) return null;
      if (act === "step") rogue.step(wall.game, id, body.right, body.up, now() + 30);
      else rogue.pick(wall.game, id, body.perk, now());
    }
    if (act === "beside") {
      put(wall, device, own(wall, body.to), body.side);
      wall.ordered = true;
    }
    if (act === "signal") {
      for (const d of wall.devices) if (d !== device) for (const hear of d.hear) hear("signal", JSON.stringify({ from: id, data: body.data }));
      return null;
    }
    if (act === "bring" && method === "DELETE") Object.assign(device, { thing: null, called: null });
    else if (act === "bring") {
      Object.assign(device, { thing: thingsOf(user, mine).find((t) => t.id === body.item_id)?.icon ?? "sprout", called: now() + AHEAD });
      for (const side of wall.game?.sides ?? wall.game?.heroes ?? []) if (side.id === id) side.thing = device.thing;
      if (wall.show !== "walk" && wall.arranging && wall.devices.length > 1 && wall.devices.every((d) => d.called)) start(wall, AFTER);
    }
    return tell(wall);
  }
  if (what === "floor" && wall.show === "rogue" && wall.game) rogue.lay(wall.game, body.screens, now() + AHEAD);
  if (what === "stones" && wall.show === "five" && wall.game && !wall.arranging) {
    if (method === "DELETE") Object.assign(wall.game, { won: null, stones: wall.game.stones.slice(0, -1) });
    else placeStone(wall.game, body);
  }
  if (what === "show") {
    Object.assign(wall, { show: body.show, arranging: true, ripple: null, spins: [], game: null });
    for (const d of wall.devices) Object.assign(d, { thing: null, called: null });
  }
  if (what === "spin" && wall.show === "table" && !wall.arranging) wall.spins = [...wall.spins, { by: body.by, at: now() + AHEAD }].slice(0, 24);
  if (what === "ripple") wall.ripple = { x: body.x, at: now() + AHEAD };
  if (what === "arranging") {
    if (!body.on && wall.show !== "walk") for (const d of wall.devices) Object.assign(d, { thing: d.thing ?? "sprout", called: d.called ?? now() });
    if (!body.on && (wall.show !== "walk" || wall.arranging)) start(wall, AHEAD);
    wall.arranging = body.on;
  }
  return tell(wall);
}

function gone(wall, device) {
  wall.devices = wall.devices.filter((d) => d !== device);
  if (wall.show === "rogue" && wall.game) rogue.drop(wall.game, device.id, now());
  if (!wall.devices.length) return walls.delete(wall.code);
  tidy(wall.devices);
  if (wall.host === device.id) wall.host = inOrder(wall)[0].id;
  return tell(wall);
}

// 一块屏开始听；返回「不听了」。小窗关掉以后，过一会儿没回来就让位
export function listen(code, id, hear) {
  const wall = walls.get(code);
  const device = wall?.devices.find((d) => d.id === id);
  if (!device) return null;
  device.hear.add(hear);
  hear("wall", JSON.stringify(view(wall)));
  return () => {
    device.hear.delete(hear);
    setTimeout(() => {
      if (!device.hear.size && wall.devices.includes(device)) gone(wall, device);
    }, 3000);
  };
}
