"""三个现成的演示：情侣、家人、朋友。点开链接就领到一个编出来的人，直接拼在一起。

这些人只在内存里，不在用户表里：不会出现在附近、后台和关系里，也拿不到任何真人的清单。
领到的凭据只能用来动这一面墙，和这台设备原来的身份互不相干。
"""

import secrets
import sqlite3

from ..errors import not_found
from . import walls

# 玩法，和依次领到的人：名字、做成过的事。第一件会自动放上去
CASTS: dict[str, tuple[str, list[tuple[str, list[str]]]]] = {
    "couple": ("heart", [
        ("小满", ["hike", "music", "cook", "sea", "pet", "read", "stars"]),
        ("阿泽", ["run", "camp", "city", "paint", "swim", "home", "train"]),
    ]),
    "family": ("table", [
        ("妈妈", ["cook", "plant", "sea", "read", "home", "music"]),
        ("爸爸", ["hike", "train", "swim", "camp", "write", "city"]),
        ("小禾", ["paint", "ski", "pet", "stars", "run", "music"]),
        ("外婆", ["plant", "family", "cook", "sea", "write", "home"]),
    ]),
    "friends": ("ring", [
        ("阿岚", ["ski", "music", "hike", "city", "read", "sea"]),
        ("老周", ["camp", "run", "cook", "train", "stars", "pet"]),
        ("可可", ["paint", "sea", "city", "plant", "swim", "music"]),
        ("小北", ["swim", "stars", "write", "hike", "home", "run"]),
        ("圆圆", ["pet", "read", "ski", "cook", "camp", "city"]),
    ]),
}
MOST_PASSES = 400

# 编出来的人用负数编号，和用户表不会重
_people = {
    kind: {-(k * 10 + i + 1): name for i, (name, _) in enumerate(cast)} for k, (kind, (_, cast)) in enumerate(CASTS.items())
}
for _kind, (_, _cast) in CASTS.items():
    for _id, (_, _icons) in zip(_people[_kind], _cast):
        walls.made_up[_id] = [{"id": n + 1, "icon": icon} for n, icon in enumerate(_icons)]

_passes: dict[str, tuple[str, int]] = {}
_codes: dict[str, str] = {}


def person(key: str, code: str | None) -> int | None:
    """凭据是哪个编出来的人。只在他那一面墙上有效。"""
    kind, user_id = _passes.get(key, (None, None))
    return user_id if kind and code and _codes.get(kind) == code else None


def enter(conn: sqlite3.Connection, kind: str, screen: dict, key: str | None, was: str | None) -> dict:
    """领下一个空着的人，进同一面墙。带着原来的凭据就还是原来那个人；人都有了，就当成其中一位的另一块屏。"""
    if kind not in CASTS:
        raise not_found("这个演示")
    show, _ = CASTS[kind]
    people = _people[kind]
    with walls.lock:
        crowd = walls.crowd(_codes.get(kind, ""))
        _, user_id = _passes.get(key or "", (None, None))
        if user_id not in people or (user_id in crowd.values() and crowd.get(was) != user_id):
            here = list(crowd.values())
            user_id = min(people, key=here.count)  # 一样多时取排在前面的
            key = secrets.token_urlsafe(12)
        if crowd:
            made = walls.join(conn, user_id, _codes[kind], screen, was)
        else:  # 一个人也没有：换一面新的，上一拨人改过的玩法和摆法都不留
            walls.drop(_codes.get(kind, ""))
            made = walls.create(conn, user_id, screen, show)
            _codes[kind] = made["wall"]["code"]
        code, device_id = _codes[kind], made["device_id"]
        _passes[key] = (kind, user_id)
        while len(_passes) > MOST_PASSES:
            _passes.pop(next(iter(_passes)))
        if device_id != was:
            already = sum(1 for one in crowd.values() if one == user_id)
            walls.bring(conn, user_id, code, device_id, already % len(walls.made_up[user_id]) + 1)
            walls.replay(code)  # 来了新的一位，大家从头一起演
        return {"key": key, "name": people[user_id], "device_id": device_id, "wall": walls.look(code)}
