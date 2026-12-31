"""一起闯：每人一个小人，几块屏拼成一层层随机的地图，清完怪就坐气球去下一层，过一层三选一。

不用等人：谁动了一步，盯着他的怪才动一步。倒下了，同伴走过去碰一下就起来；全倒下这一趟就结束。
怪是那些拖着不去做的话。纯函数加随机数，不碰数据库。frontend/demo/rogue.js 是同一套规则，改了要一起改。
"""

from random import Random

LAST = 5  # 最后一层是大怪
START = 4  # 一开始几颗心
QUICK = 90  # 毫秒：同一个人两步之间至少隔这么久
AFTER = 130  # 毫秒：人先动完，怪再动
MOST_FX = 18
FOES = {  # 血、名字
    "blob": (2, "改天"),
    "bat": (1, "没空"),
    "stone": (4, "算了"),
    "boss": (0, "明年再说"),
}
# 三选一。once：有了就不再出现
PERKS = {
    "atk": False, "hp": False, "medic": False, "leech": True, "sweep": True, "far": True, "swift": True, "shield": True,
}
# 做过的事决定一开始会什么
GIFTS = {
    "far": ("music", "paint", "photo", "stars"),
    "swift": ("run", "cycle", "ski", "train", "trip"),
    "shield": ("family", "love", "friend", "home", "pet"),
    "medic": ("cook", "plant", "health"),
    "sweep": ("sea", "swim", "skydive", "birthday"),
    "atk": ("read", "study", "write", "work", "city"),
}
GIFT = {thing: perk for perk, things in GIFTS.items() for thing in things}
NEXT = ((1, 0), (-1, 0), (0, 1), (0, -1))


def _hero(player: dict) -> dict:
    hero = {
        **player, "c": 0, "r": 0, "from": [0, 0], "at": 0, "hit": None, "hurt": 0, "hp": START, "max": START, "atk": 1,
        "perks": [], "shield": 0, "offer": None, "down": False, "kills": 0, "steps": 0, "last": 0,
    }
    _gain(hero, GIFT.get(player["thing"], "hp"))
    return hero


def _gain(hero: dict, perk: str) -> None:
    hero["perks"] = [*hero["perks"], perk]
    if perk == "atk":
        hero["atk"] += 1
    if perk == "hp":
        hero["max"] += 2
        hero["hp"] += 2
    if perk == "shield":
        hero["shield"] = 1


def new(players: list[dict]) -> dict:
    """players：[{id, tint, thing}]。先等画面说每块屏上有哪些格子，见 lay()。"""
    return {
        "floor": 1, "phase": "map", "heroes": [_hero(p) for p in players], "foes": [], "rocks": [], "hearts": [],
        "door": None, "fx": [], "over": None, "moves": 0, "_cells": set(), "_seq": 0,
    }


def _reach(cells: set, start: tuple[int, int]) -> dict[tuple[int, int], int]:
    """从 start 走到每一格要几步。"""
    far, edge = {start: 0}, [start]
    for c, r in edge:
        for right, up in NEXT:
            to = (c + right, r + up)
            if to in cells and to not in far:
                far[to] = far[(c, r)] + 1
                edge.append(to)
    return far


def _at(one: dict) -> tuple[int, int]:
    return one["c"], one["r"]


def _put(one: dict, cell: tuple[int, int], at: int) -> None:
    one["from"], one["at"] = [one["c"], one["r"]], at
    one["c"], one["r"] = cell


def _fx(game: dict, kind: str, cell: tuple[int, int], at: int, tint: int | None = None) -> None:
    game["fx"] = [*game["fx"], {"kind": kind, "c": cell[0], "r": cell[1], "at": at, "tint": tint}][-MOST_FX:]


def lay(game: dict, screens: list[dict], at: int, rng: Random) -> bool:
    """铺一层。screens：[{id, cells: [(c, r)]}]，谁的小人就从谁的屏里出发。"""
    if game["phase"] != "map":
        return False
    cells = {tuple(cell) for screen in screens for cell in screen["cells"]}
    rooms = []
    left = set(cells)
    while left:
        room = set(_reach(cells, next(iter(left))))
        rooms.append(room)
        left -= room
    cells = max(rooms, key=len, default=set())
    if len(cells) < 12:
        return False
    taken: set = set()
    for hero in game["heroes"]:
        own = [c for s in screens if s["id"] == hero["id"] for c in map(tuple, s["cells"]) if c in cells - taken] or sorted(cells - taken)
        middle = (sum(c for c, _ in own) / len(own), sum(r for _, r in own) / len(own))
        hero["c"], hero["r"] = min(own, key=lambda q: abs(q[0] - middle[0]) + abs(q[1] - middle[1]))
        hero["from"], hero["at"], hero["hit"], hero["steps"] = [hero["c"], hero["r"]], at, None, 0
        taken.add(_at(hero))
    near = {(c + x, r + y) for c, r in taken for x in (-1, 0, 1) for y in (-1, 0, 1)}
    free, rocks = set(cells), []
    spots = sorted(cells - near)
    rng.shuffle(spots)
    for spot in spots[: 2 * len(cells) // 9]:
        if len(rocks) >= min(40, len(cells) // 9):
            break
        if len(_reach(free - {spot}, _at(game["heroes"][0]))) == len(free) - 1:
            free.discard(spot)
            rocks.append(list(spot))
    far = lambda q: min(abs(q[0] - c) + abs(q[1] - r) for c, r in taken)  # noqa: E731
    spots = sorted(free - taken)
    rng.shuffle(spots)
    spots.sort(key=lambda q: far(q) < 4)  # 先挑离人远的
    people, floor = len(game["heroes"]), game["floor"]
    kinds = ["boss", *["blob", "bat"] * people] if floor == LAST else [
        rng.choice(["blob", "bat", "blob"] if floor < 3 else ["blob", "bat", "stone"]) for _ in range(min(1 + people + round(floor * people * 0.75), len(free) // 5))
    ]
    foes = []
    for kind in kinds:
        hp = 6 + 6 * people if kind == "boss" else FOES[kind][0]
        foes.append(_new(game, kind, spots.pop(0), at, hp))
    hearts = [list(spots.pop()) for _ in range((1 + people) // 2) if spots]
    game.update(phase="play", foes=foes, rocks=rocks, hearts=hearts, door=None, fx=[], born=at, _cells=free)
    return True


def join(game: dict, player: dict, at: int) -> None:
    """中途来的人：站到同伴旁边。"""
    if any(h["id"] == player["id"] for h in game["heroes"]):
        return
    hero = _hero(player)
    game["heroes"].append(hero)
    if game["phase"] == "pick":
        return
    busy = {_at(one) for one in [*game["heroes"][:-1], *game["foes"]]}
    spot = next((q for q in _reach(game["_cells"], _at(game["heroes"][0])) if q not in busy), None) if game["_cells"] else None
    if spot:
        hero["c"], hero["r"] = spot
        hero["from"], hero["at"] = list(spot), at


def drop(game: dict, hero_id: str, at: int, rng: Random) -> None:
    game["heroes"] = [h for h in game["heroes"] if h["id"] != hero_id]
    if game["heroes"]:
        _settle(game, at, rng)


def _settle(game: dict, at: int, rng: Random) -> None:
    """这一步以后：都倒下了、清完了、都选好了。"""
    if game["phase"] == "pick" and all(h["offer"] is None for h in game["heroes"]):
        game["floor"] += 1
        game["phase"] = "map"
        for hero in game["heroes"]:
            hero["hp"] = min(hero["max"], hero["hp"] + 1 + 2 * hero["perks"].count("medic"))
            hero["shield"] = int("shield" in hero["perks"])
    if game["phase"] != "play":
        return
    if all(h["down"] for h in game["heroes"]):
        game["phase"], game["over"] = "over", {"won": False, "at": at}
    elif not game["foes"] and not game["door"]:
        up = next(h for h in game["heroes"] if not h["down"])
        busy = {_at(h) for h in game["heroes"]} | {tuple(q) for q in game["hearts"]}
        ways = [(abs(steps - 4), rng.random(), q) for q, steps in _reach(game["_cells"], _at(up)).items() if q not in busy]
        spot = min(ways)[2]
        game["door"] = {"c": spot[0], "r": spot[1], "at": at + 300}


def _strike(game: dict, hero: dict, foe: dict, at: int) -> None:
    around = [foe]
    if "sweep" in hero["perks"]:
        around += [f for f in game["foes"] if f is not foe and max(abs(f["c"] - hero["c"]), abs(f["r"] - hero["r"])) <= 1]
    hero["hit"] = {"c": foe["c"], "r": foe["r"], "at": at}
    for one in around:
        one["hp"] -= hero["atk"]
        one["hurt"] = at + 60
        if one["hp"] <= 0:
            game["foes"].remove(one)
            _fx(game, one["kind"], _at(one), at + 60, hero["tint"])
            hero["kills"] += 1
            if "leech" in hero["perks"] and hero["kills"] % 2 == 0:
                hero["hp"] = min(hero["max"], hero["hp"] + 1)


def _hurt(game: dict, hero: dict, at: int) -> None:
    hero["hurt"] = at
    if hero["shield"]:
        hero["shield"] = 0
        return
    hero["hp"] -= 1
    if hero["hp"] <= 0:
        hero["hp"], hero["down"] = 0, True
        _fx(game, "down", _at(hero), at, hero["tint"])


def _foe(game: dict, foe: dict, hero: dict, at: int, rng: Random) -> None:
    """挨着人先鼓一下，下一步才打：看见它鼓起来就可以躲开。"""
    foe["ticks"] += 1
    reach = (lambda h: max(abs(h["c"] - foe["c"]), abs(h["r"] - foe["r"])) == 1) if foe["kind"] == "boss" else (lambda h: abs(h["c"] - foe["c"]) + abs(h["r"] - foe["r"]) == 1)
    near = [h for h in game["heroes"] if not h["down"] and reach(h)]
    if foe["wind"]:
        foe["wind"] = 0
        if near:
            foe["hit"] = {"c": near[0]["c"], "r": near[0]["r"], "at": at}
            for one in near if foe["kind"] == "boss" else near[:1]:
                _hurt(game, one, at + 60)
        return
    if near:
        foe["wind"] = at
        return
    if foe["kind"] == "boss" and foe["ticks"] % 7 == 0 and len(game["foes"]) < 3 + 2 * len(game["heroes"]):
        _call(game, foe, at, rng)
        return
    if foe["kind"] in ("stone", "boss") and foe["ticks"] % 2:
        return
    far = _reach(game["_cells"], _at(hero))
    busy = {_at(one) for one in [*game["foes"], *game["heroes"]]}
    for _ in range(2 if foe["kind"] == "bat" else 1):
        ways = [(far[q], rng.random(), q) for right, up in NEXT if (q := (foe["c"] + right, foe["r"] + up)) in far and q not in busy]
        if not ways or min(ways)[0] >= far.get(_at(foe), 999) or min(ways)[0] == 0:
            break
        start = foe["from"] if foe["at"] == at else [foe["c"], foe["r"]]
        _put(foe, min(ways)[2], at)
        foe["from"] = start


def _new(game: dict, kind: str, cell: tuple[int, int], at: int, hp: int) -> dict:
    game["_seq"] += 1
    return {"id": game["_seq"], "kind": kind, "c": cell[0], "r": cell[1], "from": list(cell), "at": at, "hit": None, "hurt": 0, "hp": hp, "max": hp, "wind": 0, "ticks": 0}


def _call(game: dict, boss: dict, at: int, rng: Random) -> None:
    """大怪隔一阵就喊来一个小的。"""
    busy = {_at(one) for one in [*game["foes"], *game["heroes"]]}
    near = [q for q, steps in _reach(game["_cells"], _at(boss)).items() if steps <= 2 and q not in busy]
    if near:
        kind = rng.choice(["blob", "bat"])
        game["foes"].append(_new(game, kind, rng.choice(near), at, FOES[kind][0]))


def step(game: dict, hero_id: str, right: int, up: int, at: int, rng: Random) -> bool:
    """往那边走一步：前面是怪就打，是倒下的同伴就拉起来。right、up 是手指离小人几格。"""
    hero = next((h for h in game["heroes"] if h["id"] == hero_id), None)
    if game["phase"] != "play" or hero is None or hero["down"] or at - hero["last"] < QUICK:
        return False
    sign = lambda v: (v > 0) - (v < 0)  # noqa: E731
    ways = [(sign(right), 0), (0, sign(up))]
    ways = [w for w in (ways if abs(right) >= abs(up) else ways[::-1]) if any(w)]
    done, moved = not ways, False  # 点在自己身上：歇一步
    for x, y in ways:
        for far in range(1, 4 if "far" in hero["perks"] else 2):
            cell = (hero["c"] + x * far, hero["r"] + y * far)
            if cell not in game["_cells"]:
                break
            foe = next((f for f in game["foes"] if _at(f) == cell), None)
            if foe:
                _strike(game, hero, foe, at)
                done = True
                break
        if done:
            break
        cell = (hero["c"] + x, hero["r"] + y)
        friend = next((h for h in game["heroes"] if _at(h) == cell and h is not hero), None)
        if friend and friend["down"]:
            friend["down"], friend["hp"] = False, 2
            hero["hit"] = {"c": cell[0], "r": cell[1], "at": at}
            _fx(game, "up", cell, at, friend["tint"])
            done = True
        elif cell in game["_cells"]:
            over = (hero["c"] + 2 * x, hero["r"] + 2 * y)
            if friend and over in game["_cells"] and over not in {_at(one) for one in [*game["heroes"], *game["foes"]]}:
                cell = over  # 从同伴头上跳过去，不碰动他
            elif friend:  # 跳不过去才换个位置
                _put(friend, _at(hero), at)
            _put(hero, cell, at)
            done = moved = True
        if done:
            break
    if not done:
        return False
    hero["last"] = at
    hero["steps"] += 1
    game["moves"] += 1
    if list(_at(hero)) in game["hearts"]:
        game["hearts"] = [q for q in game["hearts"] if q != list(_at(hero))]
        hero["hp"] = min(hero["max"], hero["hp"] + 2)
        _fx(game, "heart", _at(hero), at + 120, hero["tint"])
    if game["door"] and _at(hero) == (game["door"]["c"], game["door"]["r"]):
        _leave(game, at, rng)
        return True
    if not (moved and "swift" in hero["perks"] and hero["steps"] % 2):
        up_now = [h for h in game["heroes"] if not h["down"]]
        for foe in list(game["foes"]):
            if hero["down"]:
                break
            if min(up_now, key=lambda h: (abs(h["c"] - foe["c"]) + abs(h["r"] - foe["r"]), h is not hero)) is hero:
                _foe(game, foe, hero, at + AFTER, rng)
    _settle(game, at, rng)
    return True


def _leave(game: dict, at: int, rng: Random) -> None:
    """上气球，大家一起走。倒下的也带上。"""
    if game["floor"] == LAST:
        game["phase"], game["over"] = "over", {"won": True, "at": at}
        return
    game["phase"] = "pick"
    for hero in game["heroes"]:
        if hero["down"]:
            hero["down"], hero["hp"] = False, 2
        left = [perk for perk, once in PERKS.items() if not (once and perk in hero["perks"])]
        hero["offer"] = rng.sample(left, 3)


def pick(game: dict, hero_id: str, perk: str, at: int, rng: Random) -> bool:
    hero = next((h for h in game["heroes"] if h["id"] == hero_id), None)
    if game["phase"] != "pick" or hero is None or perk not in (hero["offer"] or ()):
        return False
    hero["offer"] = None
    _gain(hero, perk)
    _settle(game, at, rng)
    return True
