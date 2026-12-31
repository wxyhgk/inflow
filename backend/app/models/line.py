"""排队：模型只有一份，大家先来后到；人太多时直接告诉对方要等多久。"""

import asyncio
import threading
import time
from collections import deque
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager, contextmanager

from fastapi import HTTPException

STEP = 0.03


class Line:
    """at_once 个同时进行，连同排队最多 limit 个。线程和协程都能排，先到先得。"""

    def __init__(self, at_once: int, limit: int, seconds_each: float):
        self.at_once, self.limit, self.seconds_each = at_once, limit, seconds_each
        self._tickets: deque[object] = deque()
        self._lock = threading.Lock()

    def _join(self) -> object:
        with self._lock:
            if len(self._tickets) >= self.limit:
                wait = max(1, round(len(self._tickets) / self.at_once * self.seconds_each))
                raise HTTPException(
                    503,
                    {"code": "busy", "message": f"现在用的人有点多，大约 {wait} 秒后再试。", "wait": wait},
                    {"Retry-After": str(wait)},
                )
            ticket = object()
            self._tickets.append(ticket)
            return ticket

    def _served(self, ticket: object) -> bool:
        with self._lock:
            return self._tickets.index(ticket) < self.at_once

    def _leave(self, ticket: object, took: float | None) -> None:
        with self._lock:
            self._tickets.remove(ticket)
            if took is not None:
                self.seconds_each = 0.7 * self.seconds_each + 0.3 * took

    @contextmanager
    def turn(self) -> Iterator[None]:
        ticket, started = self._join(), None
        try:
            while not self._served(ticket):
                time.sleep(STEP)
            started = time.monotonic()
            yield
        finally:
            self._leave(ticket, time.monotonic() - started if started else None)

    @asynccontextmanager
    async def turn_async(self) -> AsyncIterator[None]:
        """对方中途断开时协程被取消，位置立刻让出来。"""
        ticket, started = self._join(), None
        try:
            while not self._served(ticket):
                await asyncio.sleep(STEP)
            started = time.monotonic()
            yield
        finally:
            self._leave(ticket, time.monotonic() - started if started else None)
