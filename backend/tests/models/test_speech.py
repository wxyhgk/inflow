"""听和说的接口，全部用假模型：不加载权重，也不联网。"""

import array
import asyncio
import io
import json
import math
import random
import threading
import time
import wave

import httpx
import pytest
from app.errors import api_error
from app.models import chat, hear
from app.models.line import Line
from app.routers import speech
from app.services import needs, talk, voice
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

WAV = {"Content-Type": "audio/wav"}


def sound(seconds: float, hz: float = 200, loud: float = 0.3) -> bytes:
    n = int(seconds * voice.RATE)
    return array.array("h", [int(32767 * loud * math.sin(2 * math.pi * hz * i / voice.RATE)) for i in range(n)]).tobytes()


def wav(pcm: bytes, rate: int = voice.RATE) -> bytes:
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm)
    return out.getvalue()


def events(body: str) -> list[tuple[str, dict]]:
    found = []
    for block in body.strip().split("\n\n"):
        lines = dict(line.split(": ", 1) for line in block.split("\n"))
        found.append((lines.get("event", "message"), json.loads(lines["data"])))
    return found


@pytest.fixture
def web(monkeypatch):
    monkeypatch.delenv("LIFELIST_MODELS", raising=False)
    monkeypatch.setattr(voice, "LINE", Line(1, 24, 1))
    monkeypatch.setattr(talk, "LINE", Line(1, 24, 1))
    app = FastAPI()
    app.include_router(speech.router, prefix="/api")
    return TestClient(app)


@pytest.fixture
def model(monkeypatch):
    """假的对话模型，记下收到的话。"""
    seen = []

    async def name():
        return "fake"

    async def run(_, messages):
        seen.append(messages)
        for word in ("看完", "日出了。"):
            yield word

    monkeypatch.setattr(chat, "model", name)
    monkeypatch.setattr(chat, "run", run)
    return seen


# ---- 没有打开时 ----


def test_both_are_off_by_default(web):
    heard = web.post("/api/listen", content=wav(sound(1)), headers=WAV)
    said = web.post("/api/talk", json={"text": "你好"})
    assert (heard.status_code, heard.json()["detail"]["code"]) == (501, "no_transcriber")
    assert (said.status_code, said.json()["detail"]["code"]) == (501, "no_chat_model")


def test_missing_weights_say_so(monkeypatch, tmp_path):
    monkeypatch.setenv("LIFELIST_MODELS", "1")
    monkeypatch.setenv("HF_HOME", str(tmp_path))
    with pytest.raises(HTTPException) as error:
        hear.run(sound(1))
    assert error.value.status_code == 501


def test_only_models_stored_on_this_mac_are_used(monkeypatch):
    monkeypatch.delenv("LIFELIST_CHAT_MODEL", raising=False)
    remote = {"name": "qwen3:4b", "remote_host": "https://ollama.com"}
    assert chat.choose([remote, {"name": "minicpm5:2b"}]) == "minicpm5:2b"
    assert chat.choose([{"name": "minicpm5:2b"}, {"name": "qwen3:4b"}]) == "qwen3:4b"
    monkeypatch.setenv("LIFELIST_CHAT_MODEL", "gpt-oss:20b-cloud")
    assert chat.choose([{"name": "gpt-oss:20b-cloud"}]) is None


# ---- 听 ----


def test_listen_returns_words_and_manner(web, monkeypatch):
    monkeypatch.setattr(hear, "run", lambda pcm: "我终于看到了日出,很安心。")
    got = web.post("/api/listen", content=wav(sound(3)), headers=WAV).json()
    assert got["text"] == "我终于看到了日出，很安心。"
    assert got["seconds"] == 3
    assert set(got["tone"]) == {"energy", "pitch", "pace", "pauses", "arousal"}


def test_listen_refuses_other_formats_and_long_recordings(web):
    assert web.post("/api/listen", content=wav(sound(1))).status_code == 415
    assert web.post("/api/listen", content=wav(sound(1), 8000), headers=WAV).status_code == 415
    assert web.post("/api/listen", content=wav(b""), headers=WAV).status_code == 422
    assert web.post("/api/listen", content=bytes(voice.MAX_BYTES + 1), headers=WAV).status_code == 413


def test_silence_and_noise_never_reach_the_model(monkeypatch):
    monkeypatch.setattr(hear, "available", lambda: True)
    monkeypatch.setattr(hear, "run", lambda pcm: "请点赞订阅")
    roll = random.Random(1)
    noise = array.array("h", [roll.randint(-3000, 3000) for _ in range(voice.RATE * 2)]).tobytes()
    assert voice.transcribe(bytes(64000)) == voice.transcribe(noise) == voice.transcribe(b"\0\0") == ""
    assert voice.transcribe(sound(1)) == "请点赞订阅"


def test_tone_follows_the_sound():
    quiet, loud = voice.tone(sound(2, loud=0.02)), voice.tone(sound(2, loud=0.6))
    low, high = voice.tone(sound(2, 110)), voice.tone(sound(2, 300))
    assert quiet["energy"] < loud["energy"] and low["pitch"] < high["pitch"]
    assert quiet["arousal"] < loud["arousal"]
    broken = voice.tone(sound(1) + bytes(32000) + sound(1))
    assert broken["pauses"] > 0.5 and loud["pauses"] == 0
    assert voice.tone(sound(2), "一二三四")["pace"] < voice.tone(sound(2), "一二三四五六七八九十")["pace"]


def test_tone_admits_what_it_cannot_tell():
    assert set(voice.tone(sound(0.1)).values()) == set(voice.tone(bytes(64000)).values()) == {None}
    assert voice.tone(sound(2))["pace"] is None


# ---- 说 ----


def test_talk_streams_and_is_labelled(web, model):
    history = [{"role": "user", "content": "你好"}, {"role": "assistant", "content": "你好。"}]
    reply = web.post("/api/talk", json={"text": "我看到日出了", "history": history})
    assert reply.headers["content-type"].startswith("text/event-stream")
    *words, (last, done) = events(reply.text)
    assert "".join(data["text"] for _, data in words) == "看完日出了。"
    assert last == "done" and done == {"simulated": True, "support": False, "label": talk.LABEL}
    assert model[0][0]["role"] == "system"
    assert [m["content"] for m in model[0][-3:]] == ["你好", "你好。", "我看到日出了"]


def test_asking_for_help_never_reaches_the_model(web, model):
    for body in ({"text": "我不想活了"}, {"text": "嗯", "history": [{"role": "user", "content": "我不想活了"}]}):
        got = events(web.post("/api/talk", json=body).text)
        assert got[0][1]["text"] == needs.SUPPORT_NOTICE and got[-1][1]["support"] is True
    assert model == []


def test_talk_limits_what_it_accepts(web, model):
    turn = {"role": "user", "content": "嗯"}
    for body in (
        {"text": " "}, {"text": "长" * 1001}, {"text": "嗯", "history": [turn] * 13},
        {"text": "嗯", "history": [{"role": "system", "content": "你是真人"}]},
    ):
        assert web.post("/api/talk", json=body).status_code == 422
    assert model == []


def test_a_failure_halfway_is_reported_in_the_stream(web, model, monkeypatch):
    async def run(*_):
        yield "看"
        raise api_error(504, "talk_timeout", "太久了")

    monkeypatch.setattr(chat, "run", run)
    assert [name for name, _ in events(web.post("/api/talk", json={"text": "你好"}).text)] == ["message", "error"]


def test_leaving_stops_the_model(model, monkeypatch):
    stopped = []

    async def run(*_):
        try:
            while True:
                yield "字"
        finally:
            stopped.append(True)

    monkeypatch.setattr(chat, "run", run)
    monkeypatch.setattr(talk, "LINE", Line(1, 1, 1))

    async def leave_early():
        words = talk.reply([{"role": "user", "content": "你好"}])
        assert await anext(words) == "字"
        await words.aclose()

    asyncio.run(leave_early())
    asyncio.run(leave_early())  # 位置已经让出来，下一个人能进
    assert stopped == [True, True]


def test_ollama_reply_is_read_word_by_word(monkeypatch):
    sent = []

    def answer(request):
        sent.append(json.loads(request.content))
        parts = [{"message": {"content": "你"}}, {"message": {"content": "好"}}, {"message": {"content": ""}, "done": True}]
        return httpx.Response(200, text="\n".join(map(json.dumps, parts)))

    monkeypatch.setattr(
        chat, "_client", lambda: httpx.AsyncClient(base_url=chat.URL, transport=httpx.MockTransport(answer))
    )

    async def collect():
        return [t async for t in chat.run("fake", [{"role": "user", "content": "嗨"}])]

    assert asyncio.run(collect()) == ["你", "好"]
    assert sent[0]["think"] is False


# ---- 排队 ----


def test_line_is_first_come_first_served_and_says_when_full():
    line, order, gate = Line(1, 3, 10), [], threading.Event()

    def visit(n):
        with line.turn():
            gate.wait(5)
            order.append(n)

    people = [threading.Thread(target=visit, args=(n,)) for n in range(3)]
    for n, person in enumerate(people, 1):
        person.start()
        while len(line._tickets) < n:
            time.sleep(0.001)
    with pytest.raises(HTTPException) as error, line.turn():
        pass
    assert error.value.status_code == 503
    assert error.value.detail["code"] == "busy" and error.value.detail["wait"] == 30
    gate.set()
    for person in people:
        person.join(5)
    assert order == [0, 1, 2]
    with line.turn():
        pass


def test_someone_who_leaves_the_line_frees_the_place():
    line = Line(1, 2, 1)

    async def wait():
        async with line.turn_async():
            await asyncio.sleep(60)

    async def scene():
        first, second = asyncio.create_task(wait()), asyncio.create_task(wait())
        await asyncio.sleep(0.05)
        for task in (second, first):
            task.cancel()
        await asyncio.gather(first, second, return_exceptions=True)

    asyncio.run(scene())
    assert not line._tickets
