"""能力模块：每个文件是一组能力，放进这个目录就会自动注册，不用改别处。

    @ability("记下一件做过的事。", writes=True)
    def record_done(conn, user_id, title: str) -> dict: ...

- 前两个参数固定是 conn、user_id，由框架传入，调用方看不到；其余参数要写类型，它们就是对外的参数表。
- 只调用 services/ 里的函数，不写 SQL，不提交事务。规则只在服务层有一份。
- 必须由本人决定的事不做成能力：确认需求、开启匹配、发起连接、授权语气。
"""

import importlib
import pkgutil
from collections.abc import Callable
from dataclasses import dataclass


@dataclass(frozen=True)
class Ability:
    name: str
    description: str
    writes: bool
    run: Callable[..., dict]


_registry: dict[str, Ability] = {}


def ability(description: str, *, writes: bool = False):
    def register(run):
        name = run.__name__
        if name in _registry:
            raise RuntimeError(f"能力重名：{name}")
        _registry[name] = Ability(name, description, writes, run)
        return run

    return register


def load() -> list[Ability]:
    for module in pkgutil.iter_modules(__path__):
        importlib.import_module(f"{__name__}.{module.name}")
    return list(_registry.values())
