"""三个现成的演示：情侣、家人、朋友。点开链接就直接拼在一起。

加入过、做成过事的人就是他本人，画面跟着他自己的爱好走；别人看到的只有那一件是哪一类。
没加入的领到一个编出来的人：只在内存里，不会出现在附近、后台和关系里，也拿不到任何真人的清单。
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
    "five": ("five", [
        ("阿弈", ["pet", "music", "sea", "ski", "stars", "cook"]),
        ("小棋", ["run", "paint", "hike", "plant", "swim", "camp"]),
        ("老谱", ["read", "train", "city", "cook", "write", "sea"]),
    ]),
    "rogue": ("rogue", [
        ("阿闯", ["run", "music", "sea", "pet", "cook", "read"]),
        ("小勇", ["paint", "swim", "family", "plant", "write", "ski"]),
        ("大山", ["hike", "cook", "photo", "train", "birthday", "love"]),
        ("豆豆", ["pet", "stars", "cycle", "study", "sea", "health"]),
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


def _name(conn: sqlite3.Connection, me: int) -> tuple[str, bool]:
    found = conn.execute("SELECT display_name, is_fictional FROM users WHERE id = ?", (me,)).fetchone()
    return found["display_name"], not found["is_fictional"]


def _pick(things: list[dict], shown: list[str | None], start: int) -> int:
    """放哪一件：从第 start 件数起，头一件场上还没有的。"""
    turned = [things[(start + i) % len(things)] for i in range(len(things))]
    return next((t for t in turned if t["icon"] not in shown), turned[0])["id"]


def enter(conn: sqlite3.Connection, kind: str, screen: dict, key: str | None, was: str | None, me: int | None = None) -> dict:
    """进同一面墙。me 做成过事，就是他本人，带他自己的爱好；没加入过的领下一个空着的演示人物。

    带着原来的凭据就还是原来那个人；演示人物都有了，就当成其中一位的另一块屏。
    """
    if kind not in CASTS:
        raise not_found("这个演示")
    show, _ = CASTS[kind]
    people = _people[kind]
    mine = me is not None and bool(walls.tastes(conn, me))
    with walls.lock:
        crowd = walls.crowd(_codes.get(kind, ""))
        _, user_id = _passes.get(key or "", (None, None))
        if mine:
            if user_id != me:
                user_id, key = me, secrets.token_urlsafe(12)
        elif user_id not in people or (user_id in crowd.values() and crowd.get(was) != user_id):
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
        seed = walls.as_demo(code)
        _passes[key] = (kind, user_id)
        while len(_passes) > MOST_PASSES:
            _passes.pop(next(iter(_passes)))
        if device_id != was:
            shown = [d["thing"] for d in made["wall"]["devices"] if d["id"] != device_id]
            # 自己的从最近做成的数起；演示人物每一场从不同的一件数起
            thing = _pick(walls.tastes(conn, user_id), shown, 0 if mine else seed)
            walls.bring(conn, user_id, code, device_id, thing)
            if not walls.playing(code):
                walls.replay(code)  # 来了新的一位，大家从头一起演
        name, real = _name(conn, me) if mine else (people[user_id], False)
        return {"key": key, "name": name, "real": real, "device_id": device_id, "wall": walls.look(code)}
