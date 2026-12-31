// 一起闯在浏览器里的替身：和 backend/app/services/rogue.py 同一套规则，改了要一起改。
const [LAST, START, QUICK, AFTER, MOST_FX] = [5, 4, 90, 130, 18];
const BLOOD = { blob: 2, bat: 1, stone: 4 };
const PERKS = { atk: false, hp: false, medic: false, leech: true, sweep: true, far: true, swift: true, shield: true };
const GIFTS = {
  far: ["music", "paint", "photo", "stars"], swift: ["run", "cycle", "ski", "train", "trip"], shield: ["family", "love", "friend", "home", "pet"],
  medic: ["cook", "plant", "health"], sweep: ["sea", "swim", "skydive", "birthday"], atk: ["read", "study", "write", "work", "city"],
};
const NEXT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const dice = Math.random;
const any = (list) => list[Math.floor(dice() * list.length)];
const shuffle = (list) => list.map((one) => [dice(), one]).sort((a, b) => a[0] - b[0]).map(([, one]) => one);
const key = (c, r) => `${c} ${r}`;
const cellOf = (k) => k.split(" ").map(Number);
const at0 = (one) => key(one.c, one.r);
const count = (list, one) => list.filter((x) => x === one).length;

function gain(hero, perk) {
  hero.perks.push(perk);
  if (perk === "atk") hero.atk += 1;
  if (perk === "hp") [hero.max, hero.hp] = [hero.max + 2, hero.hp + 2];
  if (perk === "shield") hero.shield = 1;
}
function heroOf({ id, tint, thing }) {
  const hero = { id, tint, thing, c: 0, r: 0, from: [0, 0], at: 0, hit: null, hurt: 0, hp: START, max: START, atk: 1, perks: [], shield: 0, offer: null, down: false, kills: 0, steps: 0, last: 0 };
  gain(hero, Object.keys(GIFTS).find((perk) => GIFTS[perk].includes(thing)) ?? "hp");
  return hero;
}
export const deal = (players) => ({ floor: 1, phase: "map", heroes: players.map(heroOf), foes: [], rocks: [], hearts: [], door: null, fx: [], over: null, moves: 0, cells: new Set(), seq: 0 });

// 从 start 走到每一格要几步
function reach(cells, start) {
  const far = new Map([[start, 0]]);
  for (const k of far.keys()) {
    const [c, r] = cellOf(k);
    for (const [x, y] of NEXT) if (cells.has(key(c + x, r + y)) && !far.has(key(c + x, r + y))) far.set(key(c + x, r + y), far.get(k) + 1);
  }
  return far;
}
const foeOf = (game, kind, k, at, hp) => {
  const [c, r] = cellOf(k);
  return { id: ++game.seq, kind, c, r, from: [c, r], at, hit: null, hurt: 0, hp, max: hp, wind: 0, ticks: 0 };
};
const fx = (game, kind, one, at, tint) => (game.fx = [...game.fx, { kind, c: one.c, r: one.r, at, tint }].slice(-MOST_FX));
function put(one, k, at) {
  Object.assign(one, { from: [one.c, one.r], at });
  [one.c, one.r] = cellOf(k);
}

export function lay(game, screens, at) {
  if (game.phase !== "map") return;
  const all = new Set(screens.flatMap((s) => s.cells.map(([c, r]) => key(c, r))));
  let cells = new Set();
  for (const left = new Set(all); left.size; ) {
    const room = new Set(reach(all, [...left][0]).keys());
    for (const k of room) left.delete(k);
    if (room.size > cells.size) cells = room;
  }
  if (cells.size < 12) return;
  const taken = new Set();
  for (const hero of game.heroes) {
    let own = (screens.find((s) => s.id === hero.id)?.cells ?? []).filter(([c, r]) => cells.has(key(c, r)) && !taken.has(key(c, r)));
    if (!own.length) own = [...cells].filter((k) => !taken.has(k)).map(cellOf);
    const middle = [0, 1].map((i) => own.reduce((sum, q) => sum + q[i], 0) / own.length);
    const off = (q) => Math.abs(q[0] - middle[0]) + Math.abs(q[1] - middle[1]);
    [hero.c, hero.r] = own.reduce((a, b) => (off(b) < off(a) ? b : a));
    Object.assign(hero, { from: [hero.c, hero.r], at, hit: null, steps: 0 });
    taken.add(at0(hero));
  }
  const homes = [...taken].map(cellOf);
  const free = new Set(cells);
  const rocks = [];
  for (const k of shuffle([...cells].filter((q) => homes.every(([c, r]) => Math.max(Math.abs(cellOf(q)[0] - c), Math.abs(cellOf(q)[1] - r)) > 1))).slice(0, Math.floor((2 * cells.size) / 9))) {
    if (rocks.length >= Math.min(40, Math.floor(cells.size / 9))) break;
    free.delete(k);
    if (reach(free, at0(game.heroes[0])).size === free.size) rocks.push(cellOf(k));
    else free.add(k);
  }
  const far = (k) => Math.min(...homes.map(([c, r]) => Math.abs(cellOf(k)[0] - c) + Math.abs(cellOf(k)[1] - r)));
  const spots = shuffle([...free].filter((k) => !taken.has(k))).sort((a, b) => (far(a) < 4) - (far(b) < 4));
  const [people, floor] = [game.heroes.length, game.floor];
  const many = Math.min(1 + people + Math.round(floor * people * 0.75), Math.floor(free.size / 5));
  const kinds = floor === LAST ? ["boss", ...Array(people).fill(["blob", "bat"]).flat()] : Array.from({ length: many }, () => any(floor < 3 ? ["blob", "bat", "blob"] : ["blob", "bat", "stone"]));
  const foes = kinds.map((kind) => foeOf(game, kind, spots.shift(), at, BLOOD[kind] ?? 6 + 6 * people));
  const hearts = spots.splice(-Math.floor((1 + people) / 2)).map(cellOf);
  Object.assign(game, { phase: "play", foes, rocks, hearts, door: null, fx: [], born: at, cells: free });
}

export function join(game, player, at) {
  if (game.heroes.some((h) => h.id === player.id)) return;
  const hero = heroOf(player);
  const busy = new Set([...game.heroes, ...game.foes].map(at0));
  const spot = game.phase !== "pick" && game.cells.size && [...reach(game.cells, at0(game.heroes[0])).keys()].find((k) => !busy.has(k));
  game.heroes.push(hero);
  if (!spot) return;
  put(hero, spot, at);
  hero.from = cellOf(spot);
}
export function drop(game, id, at) {
  game.heroes = game.heroes.filter((h) => h.id !== id);
  if (game.heroes.length) settle(game, at);
}

function settle(game, at) {
  if (game.phase === "pick" && game.heroes.every((h) => !h.offer)) {
    Object.assign(game, { floor: game.floor + 1, phase: "map" });
    for (const hero of game.heroes) Object.assign(hero, { hp: Math.min(hero.max, hero.hp + 1 + 2 * count(hero.perks, "medic")), shield: Number(hero.perks.includes("shield")) });
  }
  if (game.phase !== "play") return;
  if (game.heroes.every((h) => h.down)) Object.assign(game, { phase: "over", over: { won: false, at } });
  else if (!game.foes.length && !game.door) {
    const busy = new Set([...game.heroes.map(at0), ...game.hearts.map(([c, r]) => key(c, r))]);
    const ways = shuffle([...reach(game.cells, at0(game.heroes.find((h) => !h.down)))].filter(([k]) => !busy.has(k))).sort((a, b) => Math.abs(a[1] - 4) - Math.abs(b[1] - 4));
    const [c, r] = cellOf(ways[0][0]);
    game.door = { c, r, at: at + 300 };
  }
}

function strike(game, hero, foe, at) {
  const around = [foe];
  if (hero.perks.includes("sweep")) around.push(...game.foes.filter((f) => f !== foe && Math.max(Math.abs(f.c - hero.c), Math.abs(f.r - hero.r)) <= 1));
  hero.hit = { c: foe.c, r: foe.r, at };
  for (const one of around) {
    one.hp -= hero.atk;
    one.hurt = at + 60;
    if (one.hp > 0) continue;
    game.foes = game.foes.filter((f) => f !== one);
    fx(game, one.kind, one, at + 60, hero.tint);
    hero.kills += 1;
    if (hero.perks.includes("leech") && hero.kills % 2 === 0) hero.hp = Math.min(hero.max, hero.hp + 1);
  }
}
function wounded(game, hero, at) {
  hero.hurt = at;
  if (hero.shield) return void (hero.shield = 0);
  hero.hp -= 1;
  if (hero.hp > 0) return;
  Object.assign(hero, { hp: 0, down: true });
  fx(game, "down", hero, at, hero.tint);
}

function foeActs(game, foe, hero, at) {
  foe.ticks += 1;
  const boss = foe.kind === "boss";
  const near = game.heroes.filter((h) => {
    const [x, y] = [Math.abs(h.c - foe.c), Math.abs(h.r - foe.r)];
    return !h.down && (boss ? Math.max(x, y) : x + y) === 1;
  });
  if (foe.wind) {
    foe.wind = 0;
    if (!near.length) return;
    foe.hit = { c: near[0].c, r: near[0].r, at };
    for (const one of boss ? near : near.slice(0, 1)) wounded(game, one, at + 60);
    return;
  }
  if (near.length) return void (foe.wind = at);
  const busy = new Set([...game.foes, ...game.heroes].map(at0));
  if (boss && foe.ticks % 7 === 0 && game.foes.length < 3 + 2 * game.heroes.length) {
    const spots = [...reach(game.cells, at0(foe))].filter(([k, steps]) => steps <= 2 && !busy.has(k));
    const kind = any(["blob", "bat"]);
    if (spots.length) game.foes.push(foeOf(game, kind, any(spots)[0], at, BLOOD[kind]));
    return;
  }
  if ((foe.kind === "stone" || boss) && foe.ticks % 2) return;
  const far = reach(game.cells, at0(hero));
  const start = [foe.c, foe.r];
  for (let i = 0; i < (foe.kind === "bat" ? 2 : 1); i++) {
    const ways = shuffle(NEXT.map(([x, y]) => key(foe.c + x, foe.r + y)).filter((k) => far.has(k) && !busy.has(k))).sort((a, b) => far.get(a) - far.get(b));
    if (!ways.length || far.get(ways[0]) >= (far.get(at0(foe)) ?? 999)) break;
    put(foe, ways[0], at);
    foe.from = start;
  }
}

export function step(game, id, right, up, at) {
  const hero = game.heroes.find((h) => h.id === id);
  if (game.phase !== "play" || !hero || hero.down || at - hero.last < QUICK) return;
  let ways = [[Math.sign(right), 0], [0, Math.sign(up)]];
  if (Math.abs(right) < Math.abs(up)) ways.reverse();
  ways = ways.filter(([x, y]) => x || y);
  let [done, moved] = [!ways.length, false];
  for (const [x, y] of ways) {
    for (let far = 1; far <= (hero.perks.includes("far") ? 3 : 1); far++) {
      const k = key(hero.c + x * far, hero.r + y * far);
      if (!game.cells.has(k)) break;
      const foe = game.foes.find((f) => at0(f) === k);
      if (!foe) continue;
      strike(game, hero, foe, at);
      done = true;
      break;
    }
    if (done) break;
    let k = key(hero.c + x, hero.r + y);
    const friend = game.heroes.find((h) => h !== hero && at0(h) === k);
    if (friend?.down) {
      Object.assign(friend, { down: false, hp: 2 });
      hero.hit = { c: friend.c, r: friend.r, at };
      fx(game, "up", friend, at, friend.tint);
      done = true;
    } else if (game.cells.has(k)) {
      const over = key(hero.c + 2 * x, hero.r + 2 * y);
      if (friend && game.cells.has(over) && ![...game.heroes, ...game.foes].some((one) => at0(one) === over)) k = over; // 从同伴头上跳过去，不碰动他
      else if (friend) put(friend, at0(hero), at);
      put(hero, k, at);
      done = moved = true;
    }
    if (done) break;
  }
  if (!done) return;
  hero.last = at;
  hero.steps += 1;
  game.moves += 1;
  if (game.hearts.some(([c, r]) => key(c, r) === at0(hero))) {
    game.hearts = game.hearts.filter(([c, r]) => key(c, r) !== at0(hero));
    hero.hp = Math.min(hero.max, hero.hp + 2);
    fx(game, "heart", hero, at + 120, hero.tint);
  }
  if (game.door && at0(game.door) === at0(hero)) return void leave(game, at);
  if (!(moved && hero.perks.includes("swift") && hero.steps % 2)) {
    const standing = game.heroes.filter((h) => !h.down);
    for (const foe of [...game.foes]) {
      if (hero.down) break;
      const far = (h) => Math.abs(h.c - foe.c) + Math.abs(h.r - foe.r);
      if (standing.every((h) => far(h) >= far(hero))) foeActs(game, foe, hero, at + AFTER);
    }
  }
  settle(game, at);
}

function leave(game, at) {
  if (game.floor === LAST) return void Object.assign(game, { phase: "over", over: { won: true, at } });
  game.phase = "pick";
  for (const hero of game.heroes) {
    if (hero.down) Object.assign(hero, { down: false, hp: 2 });
    hero.offer = shuffle(Object.keys(PERKS).filter((perk) => !(PERKS[perk] && hero.perks.includes(perk)))).slice(0, 3);
  }
}
export function pick(game, id, perk, at) {
  const hero = game.heroes.find((h) => h.id === id);
  if (game.phase !== "pick" || !hero?.offer?.includes(perk)) return;
  hero.offer = null;
  gain(hero, perk);
  settle(game, at);
}
