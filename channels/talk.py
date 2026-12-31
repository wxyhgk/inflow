"""听一句话，回一句话。所有平台共用。

平常由后端的 Claude Haiku 5.5 听懂（api.think），这里照它的判断去记、改名、给链接；
它用不了的时候才退回下面的关键词：拿不准就问，不乱记。
"""

import asyncio
import logging
import re
import secrets
import time
from collections import defaultdict, deque

from . import record
from .api import OWNER, LifeList, Refused, Unavailable
from .base import Message
from .store import Store

log = logging.getLogger("channels")

EDGE = " \t\r\n\u3000。．.！!，,、；;：:…~～"
HELP = "说一件做过的事，我就点亮一盏灯；说「想……」，我记成想做的事。还可以说「链接」「附近」「叫我……」或「离开」。"
WHICH = "要记下来吗？这件是做过了，还是想做？"
ODD = {
    "file": "我只看得懂文字和 .txt 文件。",
    "long": "文件太大了，聊天记录一次最多 200 KB。",
    "lost": "文件没有取下来，再发一次。",
    "hidden": "这种消息我看不到内容。把聊天记录复制成文字发来，或者发 .txt 文件。",
}
CALL = "想让大家怎么叫你？直接回名字，用微信昵称就行。"
FIRST = {  # 起名和同意记下是同一个来回，不多问
    "": "先不起名就回「好」。",
    "thing": "回了名字，刚才那句也一起记下；先不起名就回「好」，不想记就回「不」。",
    "chat": "回了名字，我就开始看聊天记录；先不起名就回「好」，不想让我看就回「不」。",
}
CALL_AGAIN = "好。那怎么叫你？先不起名就回「好」。"
EARLIER = "前一句还没记，回「好」也记下。"
MINE = "你的岛：{}\n手机要连现场这个 Wi-Fi。拿到链接的人就能进你的岛，别转给别人。"
NOT_OPEN = "这台电脑还没对 Wi-Fi 开放，暂时没有链接。"
OWNER_LINK = "主人的链接在这台电脑的「我的链接」里看。"
PRIVATE_LINK = "链接请私聊找我要，这里别人看得见。"
UNKNOWN = "看不出哪句是谁说的。全是你说的，就回「都是我」；不是的话，只把你说的那几句发来。"
NOTHING = "没看到你自己做成的，或者想做的事。"
NO_MODEL = "这台电脑上的 AI 现在用不了，聊天记录看不了。直接告诉我那件事也行。"
SURE = "离开会删掉你的全部内容，找不回来。确定要删吗？"
LATER = "刚才那句等你回了我再记。"  # 先看到内容会去哪里，回了话才往下走
NOT_ADDED = "这会儿没记上，过一会儿再说一次。"

NEARBY = {"附近", "附近有谁", "附近有人吗", "附近有几个人", "身边有几个人"}
HELLO = {"", "你好", "您好", "嗨", "hi", "hello", "在吗", "帮助", "help", "怎么用"}
YES = {"好", "好的", "好呀", "可以", "行", "嗯", "是", "是的", "对", "对的", "记吧", "记下", "ok"}
SKIP = {"跳过", "随便", "先不起", "不起名", "先不起名"}
LINK = {"链接", "打开", "我的链接", "打开链接", "给我链接", "网址"}
GONE = YES | {"确认离开", "确认", "确定", "确定要删", "删", "删吧", "删掉"}
DID = {"做过", "做过的", "做过了", "做过的事", "做了", "做成了", "做到了", "已经做了", "已经做过了"}
WANT = {"想做", "想做的", "想做的事", "还没做", "还没", "没做"}
NO = {"不", "不用", "不用了", "不要", "不记", "不记了", "算了", "都不要", "都不记"}
ALL_MINE = {"都是我", "都是我说的", "全是我", "全是我说的"}
RENAME = re.compile(r"叫我\s*(\S.{0,11})")
NAME = re.compile(r"(?:就叫我?|我叫|我是|(?:我的)?(?:名字|昵称)[是叫]?)?\s*(\S.{0,11})")
# 像一句话而不像名字：先问一句，别把刚做的事当成名字
SENTENCE = re.compile(r"[我你他她它了过没不要去做学想看读写跑吃买打练到完吗吧呢别帮，。！,!\n]|今天|昨天|明天|[\u4e00-\u9fff]{7}")

QUESTION = re.compile(r"[?？]|吗|呢$|什么|怎么|为啥")
# 「我想想」「想起」「想他」是在说话，不是要记一件事
WISH = re.compile(
    r"(?:我|今年|明年|以后|有一天|一直|还|很|特别|好|真的|也|都)*想(?!想|一想|一下|起|到|不|念|法|像|必|着|了|过|通|[他她你您])要?(.+)",
    re.DOTALL,
)
DONE = re.compile(r"终于|学会|完成|做完|\w了|(?<![难不超经通])过(?!来|去|年|节|得|敏|程|期)")
# 失去和难过的事不能自动点灯，先问
NOT_DONE = re.compile(
    r"没|不|别|想|差点|以为|如果|要是|应该|难过|[忘算对好够行]了|[累困饿病]了|烦|去世|离世|走了$|死|分手|离婚|失业|失去|丢|骗|[太要快该].{1,8}了"
)


def sort(text: str) -> tuple[str, str] | None:
    """做过的事、想做的事，或者拿不准。"""
    if QUESTION.search(text):
        return None
    if wish := WISH.fullmatch(text):
        return "open", wish[1].strip(EDGE)
    if DONE.search(text) and not NOT_DONE.search(text):
        return "done", text
    return None


def _chosen(things: list[dict], text: str) -> list[dict] | None:
    """「好」是全要，「1 3」是挑几件（编号不对就是空的）；答的是别的就是 None。"""
    if text.lower() in YES:
        return things
    if not re.fullmatch(r"[\d\s,，、和]+", text):
        return None
    wanted = {int(n) for n in re.findall(r"\d", text)}  # 最多三件，编号都是一位数
    return [thing for i, thing in enumerate(things, 1) if i in wanted]


class Chat(str):
    """等着看的聊天记录，不是一句话。"""


class Talk:
    PENDING = 600  # 问过的话，十分钟内回答才算数
    KEEP = 12  # 记得最近几句；只在内存里，隔了 PENDING 就忘掉

    def __init__(self, api: LifeList, store: Store, channel: str, label: str, most: int = 12, window: float = 60):
        self.api, self.store, self.channel, self.label = api, store, channel, label
        self.most, self.window = most, window
        self.locks: dict[str, asyncio.Lock] = defaultdict(asyncio.Lock)
        self.recent: dict[str, deque[float]] = defaultdict(deque)
        # 问了什么、为了什么、什么时候。聊天记录只在这里待到回答为止，不写盘
        self.pending: dict[str, tuple[str, object, float]] = {}
        self.said: dict[tuple[str, bool], tuple[deque[dict], float]] = {}  # 最近几句话；群里和私聊分开
        self.temporary = re.compile(rf"{label}朋友\d{{4}}")  # 还没起名时的叫法

    async def answer(self, message: Message) -> str | None:
        person = message.person
        async with self.locks[person]:
            if not self.store.first_time(self.channel, message.id):
                return None
            count = self._count(person)
            if count > self.most:
                return "说得有点快，等一分钟再继续。" if count == self.most + 1 else None
            if message.odd:
                return ODD[message.odd]
            chat = message.record or (message.text if record.looks_like(message.text) else "")
            text = message.text.strip(EDGE)
            try:
                token = self.store.token(self.channel, person)
                if token is None:
                    return await self._welcome(message, chat or text, bool(chat))
                try:
                    if chat:
                        return await self._chat(message, token, chat)
                    return await self._reply(message, token, text)
                except Refused as refused:
                    if refused.code != "join_first":
                        raise
                    # 后端被重置过，令牌失效：当作第一次来
                    self._forget(person)
                    return await self._welcome(message, chat or text, bool(chat))
            except Refused as refused:
                return refused.message
            except Unavailable as error:
                log.warning("后端不可用：%s", error)
                return "这会儿记不了，过一会儿再说一次。"

    def _count(self, person: str) -> int:
        now, times = time.monotonic(), self.recent[person]
        while times and now - times[0] > self.window:
            times.popleft()
        if len(times) <= self.most:  # 超出之后不再累加，免得一直刷屏就一直解不开
            times.append(now)
            return len(times)
        return self.most + 2

    def _ask(self, person: str, what: str, about: object = None) -> None:
        asked = self.pending[person] = (what, about, time.monotonic())

        def gone() -> None:
            if self.pending.get(person) is asked:
                del self.pending[person]

        asyncio.get_running_loop().call_later(self.PENDING, gone)

    def _asked(self, person: str) -> tuple[str, object]:
        what, about, at = self.pending.pop(person, ("", None, 0.0))
        return (what, about) if time.monotonic() - at < self.PENDING else ("", None)

    def _forget(self, person: str) -> None:
        self.store.forget(self.channel, person)
        self.pending.pop(person, None)
        self._hush(person)

    def _hush(self, person: str) -> None:
        self.said.pop((person, True), None)
        self.said.pop((person, False), None)

    def _lines(self, message: Message) -> deque[dict]:
        lines, at = self.said.get((message.person, message.group), (deque(maxlen=self.KEEP), 0.0))
        if time.monotonic() - at > self.PENDING:
            lines.clear()
        self.said[(message.person, message.group)] = (lines, time.monotonic())
        return lines

    def _heard(self, message: Message, text: str, reply: str) -> str:
        """记住这一来一回，下一句才接得上。"""
        self._lines(message).extend(({"me": True, "text": text[:1000]}, {"me": False, "text": reply[:1000]}))
        return reply

    async def _welcome(self, message: Message, text: str, chat: bool = False) -> str:
        """先让人看到内容会去哪里；看到之前说的那句话还没有记下。"""
        person, notice = message.person, await self.api.notice()
        given = RENAME.fullmatch(text)
        # 不用平台上的标识当名字：别人看得到
        name = given[1].strip() if given else f"{self.label}朋友{secrets.randbelow(9000) + 1000}"
        token = await self.api.join(name)
        self.store.remember(self.channel, person, token)
        self.store.set_mark(self._mark("link", person), "")
        if support := await self.api.support_notice(token, text):
            return f"{support}\n\n{notice}"
        if given:
            return f"{notice}\n\n好，{name}。{HELP}"
        thing = chat or text.lower() not in HELLO | NEARBY | YES | LINK | {"离开"}
        self.store.set_mark(self._mark("name", person), "asked")
        self._ask(person, "first", Chat(text) if chat else text if thing or text in LINK else "")
        if not chat and await self.api.thinks():
            self._heard(message, text or "你好", CALL)
            return f"{notice}\n\n{CALL}{LATER if thing else ''}"
        return f"{notice}\n\n{CALL}{FIRST['chat' if chat else 'thing' if thing else '']}"

    def _mark(self, what: str, person: str) -> str:
        return f"{what}\0{self.channel}\0{person}"

    async def _reply(self, message: Message, token: str, text: str) -> str:
        person = message.person
        asked, earlier = self._asked(person)
        if asked == "leave" and text in GONE:
            await self.api.leave(token)
            self._forget(person)
            return "已经离开，你的内容都删掉了。"
        choosing = (asked == "whose" and self._whose(earlier, text) is not None) or (asked == "picks" and _chosen(earlier, text) is not None)
        if text and not choosing and not isinstance(earlier, Chat) and text not in LINK:
            if (done := await self._think(message, token, text)) is not None:
                return done
        if asked == "first" and text.lower() in YES | SKIP:
            return await self._go_on(message, token, earlier)
        if asked == "called":
            name, earlier = earlier
            if text.lower() in YES:
                return await self._rename(message, token, name, earlier)
            asked = "first"
            if text in NO | {"不是"}:
                self._ask(person, "first", earlier)
                return CALL_AGAIN
        if asked == "which" and text in DID | WANT:
            return await self._add(message, token, earlier, "done" if text in DID else "open")
        if asked == "whose" and (mine := self._whose(earlier, text)) is not None:
            return await self._pick(message, token, mine) if mine else self._who(person, earlier)
        if asked == "picks" and (chosen := _chosen(earlier, text)) is not None:
            if not chosen:
                self._ask(person, "picks", earlier)
                return "没有这个编号。要记就回「好」，只记几件就回编号。"
            return await self._add_all(message, token, chosen)
        if asked and text in NO:
            if asked == "first" and (not earlier or earlier in LINK):
                return await self._go_on(message, token, earlier)
            return "好，不记。"
        if asked == "first" and text.lower() in LINK | NEARBY | HELLO:
            self._ask(person, "first", earlier)  # 岔开问一句，前面那件还等着
        if text in LINK:
            return PRIVATE_LINK if message.group else await self._link(person, token)

        if text == "离开":
            self._ask(person, "leave")
            return SURE
        if text in NEARBY:
            count = await self.api.nearby(token)
            return f"附近有 {count} 个人。" if count else "附近暂时没有别人。"
        if text.lower() in HELLO | YES | DID | WANT | {"确认离开"}:
            return HELP
        # 先查求助，再判断别的：不能把它当成要记的事，也不能反问
        if support := await self.api.support_notice(token, text):
            return support
        earlier = earlier if asked == "first" else ""
        if name := RENAME.fullmatch(text) or (asked == "first" and sort(text) is None and NAME.fullmatch(text)):
            name = name[1].strip()
            if not SENTENCE.search(name) and not name.isdecimal():
                return await self._rename(message, token, name, earlier)
            self._ask(person, "called", (name, earlier))
            return f"要大家叫你「{name}」，就回「是」。"
        said = await self._note(message, token, text)
        if earlier and earlier not in LINK and person not in self.pending:
            self._ask(person, "first", earlier)
            return f"{said}\n\n{EARLIER}"
        return said

    async def _think(self, message: Message, token: str, text: str) -> str | None:
        """交给 Haiku 听懂，再照着做。它用不了就是 None。"""
        person = message.person
        said = [*self._lines(message), {"me": True, "text": text[:1000]}]
        found = await self.api.think(token, said)
        if found is None:
            return None
        if found["support"]:
            self._hush(person)
            return found["support"]
        return self._heard(message, text, await self._act(message, token, found))

    async def _act(self, message: Message, token: str, found: dict) -> str:
        """事情真的办成了才说办成了；没记上时不用它写好的那句。"""
        person, say, items = message.person, found["say"] or "嗯。", found["items"]
        if found["do"] == "leave":
            self._ask(person, "leave")
            return SURE
        if found["name"]:
            try:
                await self.api.rename(token, found["name"])
                self.store.set_mark(self._mark("name", person), "asked")
            except Refused as refused:
                if refused.code == "join_first":
                    raise
                say = refused.message
        added = 0
        try:
            for thing in items:
                await self.api.add(token, thing["title"], "done" if thing["done"] else "open")
                added += 1
        except (Refused, Unavailable) as error:
            if isinstance(error, Refused) and error.code == "join_first":
                raise
            why = error.message if isinstance(error, Refused) else NOT_ADDED
            return f"前 {added} 件记下了，后面的没记上。{why}" if added else why
        if message.group and items:  # 群里别人看得见，不重复内容
            say = "一盏灯亮了。" if any(i["done"] for i in items) else "记下了。"
        if found["do"] == "link":
            return f"{say}\n\n{PRIVATE_LINK if message.group else await self._link(person, token)}"
        if found["do"] == "nearby":
            count = await self.api.nearby(token)
            return f"{say}\n\n" + (f"附近有 {count} 个人。" if count else "附近暂时没有别人。")
        return say + (await self._more(message, token) if items or found["name"] else "")

    async def _go_on(self, message: Message, token: str, earlier: str) -> str:
        """名字的事说完了，接着办他一开始说的那件。"""
        if not earlier:
            return HELP
        if isinstance(earlier, Chat):
            return await self._chat(message, token, earlier)
        return await self._reply(message, token, earlier)

    async def _rename(self, message: Message, token: str, name: str, earlier: str) -> str:
        name = await self.api.rename(token, name)
        said = f"好，{name}。"
        return f"{said}\n\n{await self._go_on(message, token, earlier)}" if earlier else f"{said}{HELP}"

    async def _link(self, person: str, token: str) -> str:
        if token == OWNER:
            return OWNER_LINK
        url = await self.api.link(token)
        self.store.set_mark(self._mark("link", person), "given")
        return MINE.format(url) if url else NOT_OPEN

    async def _more(self, message: Message, token: str, always: bool = False) -> str:
        """记好以后带上他的链接：只在第一次，和每次导完聊天记录时。还是临时名字的，先问一次怎么叫。"""
        person = message.person
        named = self._mark("name", person)
        if message.group or token == OWNER or (self.store.mark(self._mark("link", person)) and not always):
            return ""
        try:
            if not self.store.mark(named) and self.temporary.fullmatch(await self.api.name(token)):
                self.store.set_mark(named, "asked")
                self._ask(person, "first", "链接")
                return f"\n\n{CALL}先不起名就回「好」。然后给你链接，打开就是你的岛。"
            return f"\n\n{await self._link(person, token)}"
        except (Refused, Unavailable):  # 事情已经记好了，链接下次再给
            return ""

    # ---- 聊天记录：里面有别人的话，只挑本人的事，先列出来，点头了才记 ----

    async def _chat(self, message: Message, token: str, text: str) -> str:
        self.pending.pop(message.person, None)
        if support := await self.api.support_notice(token, text):
            return support
        if message.group:
            return "聊天记录请私聊发给我，这里别人看得见。"
        if len(text) > record.MOST:
            return f"太长了，一次最多 {record.MOST // 10_000} 万字。挑和你有关的那一段发来。"
        said = record.parse(text)
        me = {"我", await self.api.name(token)}
        if mine := [line for who, line in said if who in me]:
            return await self._pick(message, token, mine)
        return self._who(message.person, said)

    def _who(self, person: str, said: list) -> str:
        """不猜谁是他，直接问。"""
        self._ask(person, "whose", said)
        names = record.names(said)
        if not names:
            return UNKNOWN
        listed = "\n".join(f"{i}. {name}" for i, name in enumerate(names[:9], 1))
        return f"哪个是你？回编号或名字。\n{listed}"

    @staticmethod
    def _whose(said: list, text: str) -> list[str] | None:
        """他认领的那些话；编号对不上是空的，答的是别的事就是 None。"""
        names = record.names(said)
        if text.isdecimal():
            text = names[int(text) - 1] if 0 < int(text) <= min(9, len(names)) else ""
        elif not names and text in ALL_MINE:
            return [line for _, line in said]
        elif text not in names:
            return None
        return [line for who, line in said if text and who == text]

    async def _pick(self, message: Message, token: str, mine: list[str]) -> str:
        try:
            things = await self.api.pick(token, mine)
        except Refused as refused:
            if refused.code in ("no_chat_model", "talk_timeout"):
                return NO_MODEL
            raise
        if not things:
            return NOTHING
        self._ask(message.person, "picks", things)
        listed = "\n".join(f"{i}. {'做过' if t['status'] == 'done' else '想做'}：{t['title']}" for i, t in enumerate(things, 1))
        if await self.api.thinks():
            return self._heard(message, "（发来一份聊天记录）", f"找到这些：\n{listed}\n都记下吗？")
        return f"找到这些：\n{listed}\n要记就回「好」，只记几件就回编号。"

    async def _add_all(self, message: Message, token: str, things: list[dict]) -> str:
        added = 0
        try:
            for thing in things:
                await self.api.add(token, thing["title"], thing["status"])
                added += 1
        except (Refused, Unavailable):
            if not added:
                raise
            return f"记下了前 {added} 件，后面的没记上，过一会儿再说一次。"
        return f"记下了 {added} 件。" + await self._more(message, token, always=True)

    async def _note(self, message: Message, token: str, text: str) -> str:
        found = sort(text)
        if found is None:
            self._ask(message.person, "which", text)
            return WHICH
        status, title = found
        return await self._add(message, token, title, status)

    async def _add(self, message: Message, token: str, title: str, status: str) -> str:
        title = await self.api.add(token, title, status)
        said = "一盏灯亮了" if status == "done" else "记下了一件想做的事"
        return f"{said}。" if message.group else f"{said}：{title}" + await self._more(message, token)
