"""机器人进程：同时跑几个平台，边跑边绑定新的号。由后端启动，标准输入一行一个问题，标准输出一行一个回答。

    {"id": 1, "do": "start", "who": "7-weixin", "platform": "weixin", "token": "…"}   换一张二维码
    {"id": 2, "do": "look", "who": "7-weixin"}                                        看进展
    {"id": 3, "do": "digits", "who": "7-weixin", "digits": "42"}                      填手机上的数字

回答只有 platform、state、url、note，没有凭据。后端一退出，标准输入到了头，这里跟着退出。
"""

import asyncio
import json
import logging
import sys
from dataclasses import dataclass, field

from .base import Answer, Channel, Expired, Scan, Stop
from .store import Store

log = logging.getLogger("channels")
LONGEST = 480  # 一张码最多等多久，和官方插件一样
AT_ONCE = 120  # 同时等着扫的码


@dataclass
class Session:
    platform: str
    scan: Scan = field(default_factory=Scan)
    task: asyncio.Task | None = None


class Hub:
    def __init__(self, channels: dict[str, Channel], store: Store):
        self.channels, self.store = channels, store
        self.sessions: dict[str, Session] = {}

    def handle(self, ask: dict) -> dict:
        """马上回答，不等网络。"""
        who, do = str(ask["who"]), ask["do"]
        if do == "start":
            self._start(who, ask["platform"], ask.get("token"))
        session = self.sessions.get(who)
        if session is None:
            return {"platform": "", "state": "none", "url": "", "note": ""}
        if do == "digits":
            session.scan.answer(ask["digits"])
        scan = session.scan
        return {"platform": session.platform, "state": scan.state, "url": scan.url, "note": scan.note}

    def _start(self, who: str, platform: str, token: str | None) -> None:
        if (old := self.sessions.pop(who, None)) and old.task:
            old.task.cancel()
        session = self.sessions[who] = Session(platform)
        if sum(not s.task.done() for s in self.sessions.values() if s.task) >= AT_ONCE:
            session.scan.state, session.scan.note = "failed", "现在扫码的人有点多，等一会儿再来。"
            return
        session.task = asyncio.create_task(self._bind(session, token))

    async def _bind(self, session: Session, token: str | None) -> None:
        channel, scan = self.channels[session.platform], session.scan
        try:
            async with asyncio.timeout(LONGEST):
                account = await channel.bind(scan)
            if token:  # 先认人再收消息，第一句话就不会记到别处
                self.store.remember(channel.name, channel.owner_of(account), token, linked=True)
            channel.save(account)
            scan.state, scan.note = "done", ""
            log.info("%s新接上了一个号", channel.label)
        except (Expired, TimeoutError):
            scan.state, scan.note = "expired", ""
        except Stop as stop:
            scan.state, scan.note = "failed", str(stop)
        except Exception as error:  # 只记类型，免得带出凭据
            log.error("%s扫码出错：%s", channel.label, type(error).__name__)
            scan.state, scan.note = "failed", "没有接上，换一张再试。"
        finally:
            scan.url = ""

    async def run(self, answers: dict[str, Answer], source: asyncio.StreamReader, out=sys.stdout) -> None:
        for channel in self.channels.values():
            channel.forever = True
        working = [asyncio.create_task(c.run(answers[name])) for name, c in self.channels.items()]
        try:
            while line := await source.readline():
                ask = json.loads(line)
                try:
                    found = self.handle(ask)
                except (KeyError, TypeError) as error:
                    log.error("没听懂后端的话：%s", type(error).__name__)
                    found = {"state": "failed", "note": "没有接上，换一张再试。", "platform": "", "url": ""}
                print(json.dumps({"id": ask.get("id"), **found}, ensure_ascii=False), file=out, flush=True)
        finally:
            working += [s.task for s in self.sessions.values() if s.task]
            for task in working:
                task.cancel()
            await asyncio.wait(working, timeout=3)  # 告诉平台下线了；等不到也要走


async def stdin() -> asyncio.StreamReader:
    reader = asyncio.StreamReader()
    await asyncio.get_running_loop().connect_read_pipe(lambda: asyncio.StreamReaderProtocol(reader), sys.stdin)
    return reader
