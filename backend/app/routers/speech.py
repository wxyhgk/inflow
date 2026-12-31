import asyncio
import json
from collections.abc import AsyncIterator
from concurrent.futures import ThreadPoolExecutor
from threading import Thread
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, StringConstraints

from .. import config, models
from ..errors import api_error
from ..services import needs, talk, voice

router = APIRouter(tags=["speech"])
# 排队听写的人用自己的线程，不占其它接口的
_listeners = ThreadPoolExecutor(max_workers=voice.LINE.limit + 4, thread_name_prefix="listen")


def prepare() -> None:
    """现场用时先把模型装进内存，第一个人不用等。"""
    if config.lan():
        Thread(target=models.warm, daemon=True).start()


Words = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: Words


class Talk(BaseModel):
    text: Words
    history: Annotated[list[Turn], Field(max_length=12)] = []


@router.post("/listen")
async def listen(request: Request) -> dict:
    """请求体是一段 WAV；返回听到的字和说话的样子。录音不保存。"""
    # 要求 audio/*：别的网站想偷偷用本机的识别时，浏览器会先拦下。
    if not request.headers.get("content-type", "").startswith("audio/"):
        raise api_error(415, "bad_audio", "Content-Type 要是 audio/wav。")
    body = bytearray()
    async for chunk in request.stream():
        body += chunk
        if len(body) > voice.MAX_BYTES:
            raise api_error(413, "too_long", f"一次最多说 {voice.MAX_SECONDS} 秒。")
    pcm = voice.read_wav(bytes(body))

    def work() -> dict:
        text = voice.transcribe(pcm)
        return {"text": text, "tone": voice.tone(pcm, text), "seconds": round(len(pcm) / 2 / voice.RATE, 2)}

    return await asyncio.get_running_loop().run_in_executor(_listeners, work)


def _event(data: dict, name: str = "") -> str:
    return (f"event: {name}\n" if name else "") + f"data: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.post("/talk")
async def speak(request: Request, body: Talk) -> StreamingResponse:
    """SSE：若干条 {text}，最后一条 event: done。中途出错时是 event: error。"""
    messages = [t.model_dump() for t in body.history] + [{"role": "user", "content": body.text}]
    support = needs.needs_support("\n".join(m["content"] for m in messages if m["role"] == "user"))
    words = talk.reply(messages)
    # 先等到第一段再开始回应：没有模型、人太多这类情况才能给出正确的状态码
    waiting = asyncio.ensure_future(anext(words, ""))
    while not (await asyncio.wait({waiting}, timeout=0.3))[0]:
        if await request.is_disconnected():
            waiting.cancel()  # 人走了，不占着队伍
    try:
        first = await waiting
    except asyncio.CancelledError:
        raise api_error(499, "gone", "对方已经离开。") from None

    async def stream() -> AsyncIterator[str]:
        try:
            if first:
                yield _event({"text": first})
            async for text in words:
                yield _event({"text": text})
        except HTTPException as error:
            yield _event(error.detail, "error")
            return
        finally:
            await words.aclose()
        yield _event({"simulated": True, "support": support, "label": "" if support else talk.LABEL}, "done")

    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})
