"""渠道的统一接口：收到一条文字，交给 answer，把它返回的文字发回去。"""

import asyncio
import ipaddress
import json
import logging
import os
import random
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urljoin, urlsplit

import httpx

log = logging.getLogger("channels")
FILE_BYTES = 200_000  # 聊天记录文件最大多少


@dataclass(frozen=True)
class Message:
    id: str  # 平台的消息 id，用来去重
    person: str = field(repr=False)  # 平台的用户标识；不同场景里认不出是同一人的，就当作不同的人
    text: str = field(repr=False)
    group: bool = False  # 旁人看得见；只有 @ 了机器人的群消息才交上来
    record: str = field(default="", repr=False)  # 一段聊天记录的原文，来自文件或转发；里面有别人说的话
    odd: str = ""  # 收到了但读不了：file 不是文字文件，long 太大，lost 没取下来，hidden 平台没给内容


Answer = Callable[[Message], Awaitable[str | None]]  # None 表示不用回


class Stop(Exception):
    """重试也没有用，要人来处理。内容直接显示给运行的人，不能带凭据或用户标识。"""


class Expired(Exception):
    """二维码过期了，要换一张。"""


class Scan:
    """一张二维码的进展。平台往里写，网页或终端来看；这里不放任何凭据。"""

    def __init__(self):
        self.state = "loading"  # loading → waiting → scanned / pin → done；或者 expired、failed
        self.url = ""  # 二维码的内容
        self.note = ""
        self._digits: asyncio.Future[str] | None = None

    def show(self, url: str) -> None:
        self.state, self.url = "waiting", url

    def scanned(self) -> None:
        self.state, self.note = "scanned", ""

    async def ask(self) -> str:
        """要人把手机上的数字填过来。问第二遍，说明上次填的不对。"""
        self.note = "数字不对，再填一次。" if self._digits else ""
        self._digits = asyncio.get_running_loop().create_future()
        self.state = "pin"
        digits = await self._digits
        self.state = "scanned"
        return digits

    def answer(self, digits: str) -> bool:
        if self.state != "pin" or self._digits is None or self._digits.done():
            return False
        self._digits.set_result(digits)
        return True


class Channel:
    name = ""  # 和文件名相同
    label = ""  # 给人看的平台名，最多 4 个字
    scannable = False  # 能不能在网页上扫码绑定
    forever = False  # 一个号都没有时也等着，绑定了就开始收；机器人进程用
    look = 1.0  # 多久看一次有没有新绑定的号

    def __init__(self, data: Path):
        self.data = data

    async def run(self, answer: Answer) -> None:
        """一直收消息，断线自己重连；只有不该再试时才抛 Stop。"""
        raise NotImplementedError

    async def login(self) -> None:
        raise Stop(f"{self.label}不用扫码登录。")

    async def bind(self, scan: Scan) -> dict:
        """走完一张二维码，返回绑定到的号（含凭据）。过期抛 Expired，不该再试抛 Stop。"""
        raise NotImplementedError

    def save(self, account: dict) -> None:
        """存下绑定到的号，正在跑的 run 会自己发现。"""
        raise NotImplementedError

    def owner_of(self, account: dict) -> str:
        """扫码的人，和他发来的 Message.person 是同一个值。"""
        raise NotImplementedError

    async def _serve(self, accounts: Callable[[], dict[str, dict]], listen: Callable[[dict], Awaitable[None]]) -> None:
        """每个号一个任务。accounts 变了就跟着增减，不用重启。"""
        running: dict[str, tuple[dict, asyncio.Task]] = {}
        stops: list[Stop] = []

        async def keep(account: dict) -> None:
            backoff = Backoff(self.look)
            while True:
                try:
                    return await listen(account)
                except Stop as stop:
                    if self.forever:
                        log.warning("%s有一个号停下了：%s", self.label, stop)
                    else:
                        stops.append(stop)
                    return
                except Exception as error:  # 一个号出错不影响别的；只记类型，免得带出内容
                    log.error("%s有一个号出错了：%s", self.label, type(error).__name__)
                    await backoff.wait()

        async def drop(keys: list[str]) -> None:
            tasks = [running.pop(key)[1] for key in keys]
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)

        try:
            while True:
                try:
                    wanted = accounts()
                except (Stop, KeyError, TypeError):
                    if not self.forever:
                        raise
                    wanted = {key: account for key, (account, _) in running.items()}  # 文件坏了，先照旧
                await drop([key for key, (account, _) in running.items() if wanted.get(key) != account])
                for key in wanted.keys() - running.keys():
                    running[key] = wanted[key], asyncio.create_task(keep(wanted[key]))
                live = [task for _, task in running.values() if not task.done()]
                if not live and not self.forever:
                    if stops:
                        raise stops[0]
                    return
                if live:
                    await asyncio.wait(live, timeout=self.look, return_when=asyncio.FIRST_COMPLETED)
                else:
                    await asyncio.sleep(self.look)
        finally:
            await drop(list(running))


def read_secrets(path: Path, example: dict) -> dict:
    """凭据只从本地文件读。缺文件或缺字段时说明该怎么写。"""
    shape = json.dumps(example, ensure_ascii=False)
    try:
        found = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise Stop(f"缺少凭据文件 {path}\n内容应为：{shape}") from None
    except ValueError:
        raise Stop(f"{path} 不是有效的 JSON。\n内容应为：{shape}") from None
    path.chmod(0o600)
    missing = [key for key in example if not (isinstance(found, dict) and found.get(key))]
    if missing:
        raise Stop(f"{path} 里缺少：{'、'.join(missing)}\n内容应为：{shape}")
    return found


def write_secrets(path: Path, content: dict) -> None:
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    draft = path.with_suffix(".tmp")
    draft.unlink(missing_ok=True)
    with os.fdopen(os.open(draft, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as f:
        json.dump(content, f, ensure_ascii=False, indent=2)
    draft.replace(path)


class Backoff:
    """1、2、4……秒，加随机抖动，最多一分钟。"""

    def __init__(self, first: float = 1, most: float = 60):
        self.first, self.most, self.tries = first, most, 0

    def reset(self) -> None:
        self.tries = 0

    async def wait(self) -> None:
        seconds = min(self.most, self.first * 2 ** min(self.tries, 10))
        self.tries += 1
        await asyncio.sleep(seconds * random.uniform(0.5, 1))


def _public(url: str) -> bool:
    there = urlsplit(url)
    host = there.hostname or ""
    try:
        ipaddress.ip_address(host)
        return False
    except ValueError:
        return there.scheme == "https" and "." in host and not host.endswith((".local", ".localhost"))


async def fetch(http: httpx.AsyncClient, url: str, most: int = FILE_BYTES) -> bytes:
    """把平台给的文件读进内存，不落盘。只认 https 的域名，不带任何凭据；太大抛 OverflowError。"""
    for _ in range(4):
        if not _public(url):
            raise ValueError("地址不对")
        async with http.stream("GET", url) as r:
            if r.is_redirect:
                url = urljoin(url, r.headers["location"])
                continue
            r.raise_for_status()
            body = bytearray()
            async for piece in r.aiter_bytes():
                body += piece
                if len(body) > most:
                    raise OverflowError
            return bytes(body)
    raise ValueError("跳转太多")


def decode(body: bytes) -> str:
    """文字文件的内容；不是文字就抛 UnicodeError。"""
    if body[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return body.decode("utf-16")
    if b"\0" in body:
        raise UnicodeError("不是文字")
    try:
        return body.decode("utf-8-sig")
    except UnicodeDecodeError:
        return body.decode("gb18030")  # Windows 上存的常是这种
