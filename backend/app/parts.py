"""把一个目录里的模块都装上：放进去就有，拿走就没有，不用改别处。

核心坏了当场报错；附加功能坏了只停它自己，原因写在日志里。
"""

import importlib
import logging
import pkgutil
from types import ModuleType

# 少了哪一个，主线（记下 → 探索 → 匹配 → 连接 → 深度链接）就走不通
CORE = {"core", "items", "explorations", "matching", "matches", "connections", "deep_links", "people", "events", "media"}
log = logging.getLogger("uvicorn.error")


def load(package: ModuleType) -> list[ModuleType]:
    found = []
    for name in sorted(m.name for m in pkgutil.iter_modules(package.__path__)):
        try:
            found.append(importlib.import_module(f"{package.__name__}.{name}"))
        except Exception:
            if name in CORE:
                raise
            log.exception("功能 %s 没有装上，其他功能照常", name)
    return found
