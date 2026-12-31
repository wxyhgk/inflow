"""终端里的假渠道，不联网。直接打字；「#小红 跑完了五公里」换个人说，「#小红@群 ……」算在群里 @ 了机器人。"""

import asyncio
import re
import sys
from uuid import uuid4

from ..base import Answer, Channel, Message

AS = re.compile(r"#(\S+?)(@群)?\s+(.*)")


class Platform(Channel):
    name = "fake"
    label = "终端"

    async def run(self, answer: Answer) -> None:
        while line := await asyncio.to_thread(sys.stdin.readline):
            who = AS.fullmatch(line.strip())
            person, group, text = who.groups() if who else ("我", None, line)
            reply = await answer(Message(uuid4().hex, person + (group or ""), text, bool(group)))
            if reply:
                print(reply, end="\n\n", flush=True)
