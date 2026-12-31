"""几块屏拼成一个世界：谁在里面、怎么排、现在几点。

画面由每块屏自己按同一个时钟算，这里不传画面。只在内存里，服务重启就散了。
分享出去的只有灯的图案，没有文字；一起玩的时候，只有本人当场点的那一件是哪一类。
"""

import secrets
import sqlite3
import time
from collections import deque
from dataclasses import asdict, dataclass, field
from random import Random
from threading import RLock

from ..errors import api_error, not_found
from . import bonds, five, pairs, places, rogue, scenes

MOST_DEVICES, MOST_WALLS, MOST_LAMPS = 8, 50, 36
GRACE = 10.0  # 断线这么多秒还没回来，旁边的屏先靠拢
KEEP = 1800.0  # 位置、颜色和点过的楼再替他留这么久，回来就在原处
LIFTS = (-200.0, 400.0)
STEP_AHEAD = 30  # 毫秒：闯关时按下就要动，只留一点点
RIPPLE_AHEAD = 150  # 毫秒：留出送到每块屏的时间，大家同时开始
SHOWS = ("walk", "heart", "train", "table", "ring", "five", "rogue")  # 一起玩什么；walk 是长画面，其余几种要每人先点一座自己的楼
MOST_MINE = 7
START_AFTER = 1100  # 毫秒：最后一个人点完，让他那座楼先跳完
MOST_SPINS = 24
SUITS = {"self": "walk", "couple": "heart", "family": "table", "friends": "ring"}  # 没人挑过时，按在场的人是什么关系来


@dataclass
class Device:
    id: str
    user_id: int
    name: str
    width: int
    height: int
    mm: float  # 一个像素有多少毫米，用来让不同屏上的东西一样大
    lift: float = 0.0  # 屏幕下沿比桌面高多少毫米
    gone: float | None = None
    streams: int = 0  # 刷新时新连接会先到，旧连接后断
    tint: int = 0  # 第几种颜色，换位置不变
    thing: str | None = None  # 本人点的那一件是哪一类
    called: int | None = None  # 什么时候点的
    col: int = 0  # 摆在哪一格，见 places.py；不在场的也留着
    row: int = 0
    away: bool = False  # 不在场：别的屏看不到它
    parted: bool = False  # 是自己离开的，不是断线


@dataclass
class Wall:
    code: str
    seed: int
    epoch: int
    lamps: list[str]
    devices: list[Device] = field(default_factory=list)
    arranging: bool = True
    ripple: dict | None = None
    show: str = "walk"
    demo: bool = False  # 从演示链接开的：不算附近的，见 shows.py
    chosen: bool = False  # 有人亲手挑过玩法，就不再自动换
    ordered: bool = False  # 位置已经定了，点楼不再重排
    host: str = ""  # 开屏的人那块；他走了先轮到他的另一块，再轮到第一块
    opener: str = ""  # 最早是谁开的，他断线回来还归他
    spins: list[dict] = field(default_factory=list)  # 圆桌：谁拨了几格、什么时候
    game: dict | None = None  # 五子棋下到哪儿了、闯到哪儿了，见 five.py、rogue.py
    version: int = 0
    links: dict[tuple[str, str], places.Link] = field(default_factory=dict)  # 感应到的相对位置，新的在后
    signals: deque = field(default_factory=lambda: deque(maxlen=64))  # 感应用的暗号，不解释内容
    said: int = 0


_walls: dict[str, Wall] = {}
_dice = Random()
_lock = lock = RLock()
made_up: dict[int, list[dict]] = {}  # 不在用户表里的演示人物做成过的事，见 shows.py


def now() -> int:
    return time.time_ns() // 1_000_000


def _cells(wall: Wall) -> dict[str, places.Cell]:
    """在场的每块摆在哪一格。有人不在，旁边的先靠拢；他回来就照原样散开。"""
    return places.close({d.id: (d.col, d.row) for d in wall.devices if not d.away})


def _here(wall: Wall) -> list[Device]:
    """在场的，按一笔走过去的次序；一排就是从左到右。"""
    by_id = {d.id: d for d in wall.devices}
    return [by_id[name] for name in places.trail(_cells(wall))]


def _put(wall: Wall, cells: dict[str, places.Cell]) -> None:
    """重新摆。不在场的跟着离它最近的那块走，回来还挨着它。"""
    here = [d for d in wall.devices if not d.away]
    for gone in (d for d in wall.devices if d.away):
        near = min(here, key=lambda d: abs(d.col - gone.col) + abs(d.row - gone.row) if d.id in cells else 99)
        col, row = cells[near.id]
        gone.col, gone.row = col + gone.col - near.col, row + gone.row - near.row
    for device in here:
        device.col, device.row = cells[device.id]


def view(wall: Wall) -> dict:
    here, cells = _here(wall), _cells(wall)
    people = list(dict.fromkeys(d.user_id for d in here))
    inside = ("user_id", "gone", "streams", "away", "parted")
    return {
        "code": wall.code, "seed": wall.seed, "epoch": wall.epoch, "lamps": wall.lamps,
        "devices": [
            {k: v for k, v in asdict(d).items() if k not in inside}
            # who：第几个人，只用来看出哪几块屏是同一个人的
            | {"col": cells[d.id][0], "row": cells[d.id][1], "who": people.index(d.user_id)}
            for d in here
        ],
        "arranging": wall.arranging, "ripple": wall.ripple,
        "show": wall.show, "host": wall.host, "spins": wall.spins, "ordered": wall.ordered,
        "game": wall.game and {k: v for k, v in wall.game.items() if k[0] != "_"},
    }


def _go_if_ready(wall: Wall) -> None:
    here = _here(wall)
    if wall.show != "walk" and wall.arranging and len(here) > 1 and all(d.called is not None for d in here):
        _start(wall, START_AFTER)


def _sweep() -> None:
    clock = time.monotonic()
    for wall in list(_walls.values()):
        for device in wall.devices:
            if not device.away and device.gone is not None and device.gone <= clock - GRACE:
                _step_out(wall, device)
        wall.devices = [d for d in wall.devices if not d.away or d.gone > clock - KEEP]
        if all(d.parted for d in wall.devices):
            del _walls[wall.code]


def _step_out(wall: Wall, device: Device) -> None:
    device.away = True
    if wall.game and wall.show == "rogue":
        rogue.drop(wall.game, device.id, now(), _dice)
    here = _here(wall)
    if here and wall.host == device.id:
        wall.host = next((d for d in here if d.user_id == device.user_id), here[0]).id
    _go_if_ready(wall)  # 剩下的人都点过了，就不用再等
    wall.version += 1


def _come_back(wall: Wall, device: Device) -> None:
    """回到原来的位置；那里已经有人就把他往旁边推一格。颜色已经给了别人就换一种。"""
    here = _here(wall)
    if len(here) >= MOST_DEVICES:
        raise api_error(409, "wall_full", f"最多拼 {MOST_DEVICES} 块屏。")
    if device.tint in {d.tint for d in here}:
        device.tint = _free_tint(wall)
    if (device.col, device.row) in {(d.col, d.row) for d in here}:
        side = "down" if len(here) > 1 and len({d.col for d in here}) == 1 else "right"
        moved = places.push({d.id: (d.col, d.row) for d in here}, (device.col, device.row), side)
        for other in here:
            other.col, other.row = moved[other.id]
    device.away = device.parted = False
    device.gone = time.monotonic()
    if device.id == wall.opener or not here:
        wall.host = device.id
    _catch_up(wall, device)
    wall.version += 1


def _catch_up(wall: Wall, device: Device) -> None:
    """已经演起来了才到：先带一棵小苗接上画面，不让大家从头等。"""
    if wall.show != "walk" and not wall.arranging:
        device.thing, device.called = device.thing or scenes.FALLBACK, device.called or now()
        if wall.game and wall.show == "rogue":
            rogue.join(wall.game, _player(device), now())
        elif wall.game and not wall.game["stones"]:  # 还没人下，算他一个；下起来了就等下一局
            _deal(wall)


def _player(device: Device) -> dict:
    return {"id": device.id, "tint": device.tint, "thing": device.thing}


def _deal(wall: Wall) -> None:
    """摆一盘新棋。每人一方，不管他有几块屏；全是同一个人的屏，就一块屏一方。"""
    if wall.show not in ("five", "rogue"):
        wall.game = None
        return
    here = _here(wall)
    if wall.show == "rogue":  # 一块屏一个小人
        wall.game = rogue.new([_player(d) for d in here])
        return
    sides = list({d.user_id: d for d in reversed(here)}.values())[::-1]
    if len(sides) < 2:
        sides = here
    old = wall.game or {"rounds": -1, "stones": [1]}
    wall.game = five.new([_player(d) for d in sides], old["rounds"] + bool(old["stones"]))


def _free_tint(wall: Wall) -> int:
    every = set(range(MOST_DEVICES))
    return min(every - {d.tint for d in wall.devices} or every - {d.tint for d in _here(wall)})


def _find(code: str) -> Wall:
    _sweep()
    if code not in _walls:
        raise not_found("拼屏，请核对四位数")
    return _walls[code]


def _member(code: str, user_id: int) -> Wall:
    wall = _find(code)
    if all(d.user_id != user_id or d.parted for d in wall.devices):
        raise not_found("拼屏，请核对四位数")
    return wall


def _known(wall: Wall, user_id: int, device_id: str) -> Device | None:
    return next((d for d in wall.devices if d.id == device_id and d.user_id == user_id), None)


def _own(wall: Wall, user_id: int, device_id: str) -> Device:
    device = _known(wall, user_id, device_id)
    if device is None or device.away:
        raise not_found("设备")
    return device


def _suit(conn: sqlite3.Connection, wall: Wall) -> None:
    """没人挑过、也还没开始，就按在场的人是什么关系选一种。"""
    if wall.chosen or not wall.arranging:
        return
    show = SUITS.get(bonds.between(conn, {d.user_id for d in _here(wall)}))
    if show in SHOWS:
        wall.show = show


def _enter(conn: sqlite3.Connection, wall: Wall, user_id: int, screen: dict) -> dict:
    here = _here(wall)
    if len(here) >= MOST_DEVICES:
        raise api_error(409, "wall_full", f"最多拼 {MOST_DEVICES} 块屏。")
    device = Device(id=secrets.token_hex(6), user_id=user_id, gone=time.monotonic(), tint=_free_tint(wall), **screen)
    if here:  # 先接在最后一块的右边，进来以后自己再挑
        cells = places.beside(_cells(wall), device.id, here[-1].id, "right")
        device.col, device.row = cells.pop(device.id)
        _put(wall, cells)
    wall.devices.append(device)
    wall.opener = wall.opener or device.id
    if not here:
        wall.host = device.id
    _suit(conn, wall)
    _catch_up(wall, device)
    wall.version += 1
    return {"device_id": device.id, "wall": view(wall)}


def _open(conn: sqlite3.Connection, user_id: int, most: int) -> list[dict]:
    """能放上去的事，新的在前。进来的人是谁还不知道，所以对谁藏起来的都不放上去。"""
    if user_id in made_up:
        return made_up[user_id][:most]
    done = conn.execute(
        """SELECT id, title FROM items WHERE user_id = ? AND status = 'done' AND id NOT IN (SELECT item_id FROM bond_hidden)
           ORDER BY completed_on DESC, id DESC LIMIT ?""",
        (user_id, most),
    ).fetchall()
    return [{"id": r["id"], "icon": scenes.of_item(conn, r["id"], r["title"])["icon"]} for r in done]


def create(conn: sqlite3.Connection, user_id: int, screen: dict, show: str | None = None) -> dict:
    """show 为 None：没有挑，按在场的人来选。"""
    lamps = [thing["icon"] for thing in reversed(_open(conn, user_id, MOST_LAMPS))]
    with _lock:
        _sweep()
        if len(_walls) >= MOST_WALLS:  # 没人在场的先让出来
            for empty in [w.code for w in _walls.values() if all(d.away for d in w.devices)]:
                del _walls[empty]
        if len(_walls) >= MOST_WALLS:
            raise api_error(503, "full", "现在拼屏的人太多了，请稍后再试。")
        code = next(c for c in iter(lambda: f"{secrets.randbelow(9000) + 1000}", None) if c not in _walls)
        wall = _walls[code] = Wall(code=code, seed=secrets.randbelow(1 << 31), epoch=now(), lamps=lamps, show=show or "walk", chosen=show is not None)
        return _enter(conn, wall, user_id, screen)


def crowd(code: str) -> dict[str, int]:
    """在场的每块屏是谁的。没有这面墙就是空的。"""
    with _lock:
        _sweep()
        return {d.id: d.user_id for d in _here(_walls[code])} if code in _walls else {}


def as_demo(code: str) -> int:
    """这面墙是从演示链接开的。返回它的种子，用来决定演示人物先放哪一件。"""
    with _lock:
        wall = _find(code)
        wall.demo = True
        return wall.seed


def drop(code: str) -> None:
    with _lock:
        _walls.pop(code, None)


def look(code: str) -> dict:
    with _lock:
        return view(_find(code))


def replay(code: str) -> None:
    """等最后一位的楼跳完，大家从头一起演。"""
    with _lock:
        wall = _find(code)
        _start(wall, START_AFTER)
        wall.version += 1


def nearby(conn: sqlite3.Connection, user_id: int) -> list[dict]:
    """自己的屏已经在里面的（mine）和已经连接的人开的，演着也能进。别人的仍要四位数。"""
    with _lock:
        _sweep()
        found = [(w.code, w.show, _here(w)) for w in _walls.values() if not w.demo]
        found = [(code, show, [d.tint for d in here], {d.user_id for d in here}) for code, show, here in reversed(found)]
    near = [
        {"code": code, "show": show, "tints": tints, "mine": user_id in people}
        for code, show, tints, people in found
        if user_id in people or any(pairs.are_connected(conn, user_id, p) for p in people)
    ]
    return sorted(near, key=lambda one: not one["mine"])


def join(conn: sqlite3.Connection, user_id: int, code: str, screen: dict, was: str | None = None) -> dict:
    """was：这块屏上次在这里的编号，有它就回到原来的位置，调过的大小和高度也还在。"""
    with _lock:
        wall = _find(code)
        device = _known(wall, user_id, was) if was else None
        if device is None or device.streams:
            return _enter(conn, wall, user_id, screen)
        if device.away:
            _come_back(wall, device)
        device.width, device.height, device.gone = screen["width"], screen["height"], time.monotonic()
        wall.version += 1
        return {"device_id": device.id, "wall": view(wall)}


def adjust(user_id: int, code: str, device_id: str, changes: dict) -> dict:
    with _lock:
        wall = _member(code, user_id)
        device = _own(wall, user_id, device_id)
        for key, value in changes.items():
            setattr(device, key, value)
        wall.version += 1
        return view(wall)


def beside(user_id: int, code: str, device_id: str, to: str, side: str) -> dict:
    """把任意一块放到另一块的左边、右边、上面或下面，在里面的人都能挪。

    发的是「放到谁旁边」而不是整个摆法，两块屏同时挪也不会互相盖掉。
    """
    with _lock:
        wall = _member(code, user_id)
        cells = _cells(wall)
        if device_id not in cells or to not in cells or to == device_id:
            raise not_found("另一块屏")
        _put(wall, places.close(places.beside(cells, device_id, to, side)))
        wall.links = {pair: link for pair, link in wall.links.items() if device_id not in pair}  # 手动的说了算
        wall.ordered = True
        wall.version += 1
        return view(wall)


def move(user_id: int, code: str, device_id: str, step: int) -> dict:
    """自己这块沿着次序往前或往后一格，一排就是往左往右。"""
    with _lock:
        wall = _member(code, user_id)
        here, cells = _here(wall), _cells(wall)
        at = here.index(_own(wall, user_id, device_id))
        to = min(max(at + step, 0), len(here) - 1)
        if to == at:
            return view(wall)
        gap = tuple(b - a for a, b in zip(cells[device_id], cells[here[to].id]))
        side = next((name for name, far in places.SIDES.items() if far == gap), "right" if step > 0 else "left")
        return beside(user_id, code, device_id, here[to].id, side)


def sensed(user_id: int, code: str, device_id: str, to: str, dx: float, dy: float | None) -> dict:
    """自动感应报来的位置。已经开始走了就不再动；没有变化就不打扰其他屏。"""
    with _lock:
        wall = _member(code, user_id)
        _own(wall, user_id, device_id)
        here = {d.id: d for d in _here(wall)}
        if to not in here or to == device_id:
            raise not_found("另一块屏")
        if not wall.arranging or len({d.row for d in here.values()}) > 1:  # 只认得一排
            return view(wall)
        for pair in ((device_id, to), (to, device_id)):
            wall.links.pop(pair, None)
        wall.links[(device_id, to)] = (dx, dy)
        before = [(d.id, d.lift) for d in here.values()]
        links = {pair: link for pair, link in wall.links.items() if here.keys() >= set(pair)}
        order, lifts = places.solve(list(here), {d.id: d.lift for d in here.values()}, links)
        _put(wall, {name: (col, 0) for col, name in enumerate(order)})
        for device in here.values():
            device.lift = min(max(lifts[device.id], LIFTS[0]), LIFTS[1])
        if before != [(d.id, d.lift) for d in _here(wall)]:
            wall.version += 1
        return view(wall)


def signal(user_id: int, code: str, device_id: str, data: str) -> None:
    with _lock:
        wall = _member(code, user_id)
        _own(wall, user_id, device_id)
        wall.said += 1
        wall.signals.append((wall.said, device_id, data))


def heard(code: str, device_id: str, seen: int | None) -> tuple[int, list[dict]]:
    """别的屏传来的暗号。刚连上时从现在听起。"""
    with _lock:
        wall = _walls.get(code)
        if wall is None or seen is None:
            return wall.said if wall else 0, []
        return wall.said, [{"from": who, "data": data} for n, who, data in wall.signals if n > seen and who != device_id]


def mine(conn: sqlite3.Connection, user_id: int, code: str, device_id: str) -> list[dict]:
    """自己能点的几件，只给自己那块屏。"""
    with _lock:
        _own(_member(code, user_id), user_id, device_id)
    return tastes(conn, user_id)


def tastes(conn: sqlite3.Connection, user_id: int) -> list[dict]:
    """一个人的爱好：每一类先出一件，免得七件都一样。"""
    things = _open(conn, user_id, 200)
    seen: set[str] = set()
    first = [t for t in things if not (t["icon"] in seen or seen.add(t["icon"]))]
    return (first + [t for t in things if t not in first])[:MOST_MINE]


def choose(user_id: int, code: str, show: str) -> dict:
    """换一种玩法，所有屏一起换。只有开屏的人能换；大家重新点。"""
    with _lock:
        wall = _member(code, user_id)
        _own(wall, user_id, wall.host)
        wall.show, wall.arranging, wall.ripple, wall.spins, wall.chosen = show, True, None, [], True
        for device in wall.devices:
            device.thing = device.called = None
        wall.game = None
        wall.version += 1
        return view(wall)


def _start(wall: Wall, wait: int) -> None:
    wall.arranging, wall.epoch, wall.ripple, wall.spins, wall.ordered = False, now() + wait, None, [], True
    _deal(wall)


def bring(conn: sqlite3.Connection, user_id: int, code: str, device_id: str, item_id: int | None) -> dict:
    """本人点了一座自己的楼：说的是「带这一件」，也说了「我是下一个」。

    给别人看的只有它是哪一类。换一件不改次序，收回见 take_back。都点过了就开始。
    位置已经定过（挪过、演过）就不再重排；演的时候也能换一件，画面接着走。
    item_id 为 None：一件做成的事也没有，带一棵小苗。
    """
    allowed = {thing["id"]: thing["icon"] for thing in _open(conn, user_id, 200)}
    if item_id is not None and item_id not in allowed:
        raise not_found("这件事")
    with _lock:
        wall = _member(code, user_id)
        device = _own(wall, user_id, device_id)
        if wall.show == "walk":
            return view(wall)
        if device.called is None and not wall.ordered:
            others = [d.id for d in _here(wall) if d is not device]
            counted = {d.id for d in wall.devices if d.called is not None}
            last = max((i for i, name in enumerate(others) if name in counted), default=-1)
            order = [*others[: last + 1], device_id, *others[last + 1 :]]
            _put(wall, {name: (col, 0) for col, name in enumerate(order)})
            wall.links = {pair: link for pair, link in wall.links.items() if device_id not in pair}
        device.thing = scenes.FALLBACK if item_id is None else allowed[item_id]
        device.called = now() + RIPPLE_AHEAD
        for side in (wall.game.get("sides") or wall.game["heroes"]) if wall.game else ():
            if side["id"] == device_id:
                side["thing"] = device.thing
        _go_if_ready(wall)
        wall.version += 1
        return view(wall)


def take_back(user_id: int, code: str, device_id: str) -> dict:
    with _lock:
        wall = _member(code, user_id)
        device = _own(wall, user_id, device_id)
        if wall.arranging and device.called is not None:
            device.thing = device.called = None
            wall.version += 1
        return view(wall)


def spin(user_id: int, code: str, by: int) -> None:
    """拨一下转盘。只记拨了几格，各屏自己算转到哪。"""
    with _lock:
        wall = _member(code, user_id)
        if wall.show != "table" or wall.arranging or len(wall.spins) >= MOST_SPINS:
            return
        wall.spins = [*wall.spins, {"by": by, "at": now() + RIPPLE_AHEAD}]
        wall.version += 1


def stone(user_id: int, code: str, c: int, r: int, n: int) -> dict:
    with _lock:
        wall = _member(code, user_id)
        if wall.game and wall.show == "five" and not wall.arranging:
            wall.game = five.place(wall.game, c, r, n, now() + RIPPLE_AHEAD)
            wall.version += 1
        return view(wall)


def take_stone(user_id: int, code: str) -> dict:
    """悔棋：收回最后一手。"""
    with _lock:
        wall = _member(code, user_id)
        if wall.game and wall.show == "five" and not wall.arranging:
            wall.game = five.undo(wall.game)
            wall.version += 1
        return view(wall)


def _rogue(wall: Wall) -> dict | None:
    return wall.game if wall.show == "rogue" and not wall.arranging else None


def lay(user_id: int, code: str, screens: list[dict]) -> dict:
    """闯关新的一层：哪块屏上有哪些格子由画面说，先到的那份算数。"""
    with _lock:
        wall = _member(code, user_id)
        here = {d.id for d in _here(wall)}
        if (game := _rogue(wall)) and rogue.lay(game, [s for s in screens if s["id"] in here], now() + RIPPLE_AHEAD, _dice):
            wall.version += 1
        return view(wall)


def step(user_id: int, code: str, device_id: str, right: int, up: int) -> None:
    """自己那块屏的小人走一步，不管他现在走到了谁的屏里。"""
    with _lock:
        wall = _member(code, user_id)
        _own(wall, user_id, device_id)
        if (game := _rogue(wall)) and rogue.step(game, device_id, right, up, now() + STEP_AHEAD, _dice):
            wall.version += 1


def pick(user_id: int, code: str, device_id: str, perk: str) -> dict:
    with _lock:
        wall = _member(code, user_id)
        _own(wall, user_id, device_id)
        if (game := _rogue(wall)) and rogue.pick(game, device_id, perk, now(), _dice):
            wall.version += 1
        return view(wall)


def playing(code: str) -> bool:
    """棋下到一半、关闯到一半：来了新的人也不重来。"""
    with _lock:
        wall = _find(code)
        if game := _rogue(wall):
            return bool(game["moves"]) and not game["over"]
        return bool(wall.game and wall.game["stones"] and not wall.game["won"])


def arrange(user_id: int, code: str, on: bool) -> dict:
    """开始时从头走起；一起玩的几种，开始过还能再来一次。"""
    with _lock:
        wall = _member(code, user_id)
        if wall.show != "walk" and not on:
            for device in _here(wall):  # 有人没点就先开始：他带一棵小苗
                device.thing, device.called = device.thing or scenes.FALLBACK, device.called or now()
            _start(wall, RIPPLE_AHEAD)
        elif wall.arranging and not on:
            _start(wall, RIPPLE_AHEAD)
        wall.arranging = on
        wall.version += 1
        return view(wall)


def ripple(user_id: int, code: str, x: float) -> None:
    with _lock:
        wall = _member(code, user_id)
        wall.ripple = {"x": x, "at": now() + RIPPLE_AHEAD}
        wall.version += 1


def leave(user_id: int, code: str, device_id: str) -> None:
    with _lock:
        wall = _member(code, user_id)
        device = _own(wall, user_id, device_id)
        device.parted, device.gone, device.thing, device.called = True, time.monotonic(), None, None
        if wall.opener == device_id:
            wall.opener = ""
        _step_out(wall, device)
        _sweep()


def connected(user_id: int, code: str, device_id: str, on: bool) -> None:
    with _lock:
        wall = _member(code, user_id)
        device = _known(wall, user_id, device_id)
        if device is None or (device.parted and on):
            raise not_found("设备")
        if on and device.away:
            _come_back(wall, device)
        device.streams = max(0, device.streams + (1 if on else -1))
        device.gone = None if device.streams else time.monotonic()


def peek(code: str, seen: int) -> tuple[int, dict | None] | None:
    """有变化才给出内容；拼屏已经散了给出 None。"""
    with _lock:
        _sweep()
        wall = _walls.get(code)
        if wall is None:
            return None
        return wall.version, view(wall) if wall.version != seen else None
