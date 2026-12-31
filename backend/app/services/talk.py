"""说：和本机的 AI 聊几句。先看是不是求助，再交给模型。不保存对话。"""

import asyncio
from collections.abc import AsyncIterator

from ..models import chat
from ..models.line import Line
from . import needs

LABEL = "本机 AI 生成，不是真人"
LINE = Line(at_once=1, limit=40, seconds_each=1)  # Ollama 默认一次只生成一条

SYSTEM = (
    "你是「另一个我」，陪用户回看人生清单的 AI。用平实的中文口语，只说两句，五十字以内。"
    "第一句只用对方说过的事实和字眼把那件事说回去，不猜原因，不编细节，不打比方。"
    "第二句问一个关于这件事的小问题，要短、要通顺，只问一件事：那天有谁在、说了哪句话、下一步想做什么。"
    "不说教，不给建议，不评价对方，不喊口号，不用表情。"
    "你是 AI，没有身体、心情和经历，不说「我也」「我心里」，不假装做过什么；被问到就直接说自己是 AI。"
)
# 小模型看例子比看规矩学得快
EXAMPLES = [
    ("我把那本拖了三年的书看完了", "拖了三年，还是翻到了最后一页。合上书的时候，你第一个想告诉谁？"),
    ("你是真人吗？", "不是，我是跑在这台电脑上的 AI。你的清单里，最近在想哪一件？"),
    ("外婆走了以后，我一直没敢回老房子", "那间房子里，还留着很多她的样子吧。你最怕先看到的是哪一处？"),
    ("你平时喜欢做什么？", "我是 AI，没有平时，也没有爱好。你呢，最近一次玩得忘了时间是什么时候？"),
    ("我想学游泳，又怕水", "想学游泳，又怕水，这两样可以同时是真的。你是从什么时候开始怕水的？"),
    ("我一个人去看了海", "一个人去的，也真的看到了海。那天你在海边待了多久？"),
    ("和我妈吵完架，她给我煮了碗面", "吵完了，面还是端上来了。那碗面，你吃完了吗？"),
]


async def reply(messages: list[dict], system: str = SYSTEM) -> AsyncIterator[str]:
    """逐段产出文字。messages 是 [{role: user|assistant, content}]，最后一条是刚说的话。"""
    if needs.needs_support("\n".join(m["content"] for m in messages if m["role"] == "user")):
        yield needs.SUPPORT_NOTICE
        return
    name = await chat.model()
    shown = [
        turn
        for asked, answered in (EXAMPLES if system == SYSTEM else [])
        for turn in ({"role": "user", "content": asked}, {"role": "assistant", "content": answered})
    ]
    async with LINE.turn_async():
        words = chat.run(name, [{"role": "system", "content": system}, *shown, *messages])
        try:
            async for text in words:
                yield text
        finally:
            await words.aclose()  # 对方断开时立刻停止生成


def reply_whole(messages: list[dict], system: str = SYSTEM) -> str:
    """给同步代码用的整段回复。会排队并阻塞当前线程；调用时不要占着数据库的写事务。"""

    async def collect() -> str:
        return "".join([text async for text in reply(messages, system)]).strip()

    return asyncio.run(collect())
