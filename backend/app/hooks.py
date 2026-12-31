"""一件事发生了，告诉关心它的模块。发的人不知道谁在听，听的人可以随时增减。

    hooks.emit("connection_closed", conn, connection_id=3)

    @hooks.on("connection_closed")
    def _end(conn, connection_id): ...

当场执行，和发生的那件事在同一个事务里：听的人出错，整件事都不算数。
"""

import sqlite3
from collections import defaultdict
from collections.abc import Callable
from functools import cache

from . import parts

EVENTS = {
    "item_changed": "一件事改了：item_id、user_id、done 是否已完成、same_wish 想做的还是不是同一件事",
    "exploration_started": "开始或接着探索：user_id、exploration_id",
    "connection_closed": "一条连接结束了：connection_id",
    "person_left": "有人离开了，内容都删了：user_id",
    "demo_reset": "演示数据恢复了，所有人都要重新来",
    "neighbours_wanted": "首页要画邻岛：user_id，found 是一个列表，更亲近的人往里加（写法见 neighbours.py）",
}
_listeners: dict[str, list[Callable]] = defaultdict(list)


def on(event: str):
    if event not in EVENTS:
        raise ValueError(f"没有这个通知：{event}")

    def register(run: Callable) -> Callable:
        _listeners[event].append(run)
        return run

    return register


@cache
def _everyone_is_here() -> None:
    """脚本或测试可能只引用了一个服务，先把其他的都装上，免得有人没听到。"""
    from . import services

    parts.load(services)


def emit(event: str, conn: sqlite3.Connection, **facts) -> None:
    if event not in EVENTS:
        raise ValueError(f"没有这个通知：{event}")
    _everyone_is_here()
    for run in _listeners[event]:
        run(conn, **facts)
