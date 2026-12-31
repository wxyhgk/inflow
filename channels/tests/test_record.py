"""聊天记录：认得出谁说的，只看本人的，点头才记，原文哪里都不留。"""

import base64
import logging
import sys
from pathlib import Path

import httpx
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import asyncio  # noqa: E402

from cryptography.hazmat.primitives import padding  # noqa: E402
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes  # noqa: E402
from test_platforms import FAST, FakeQQ, FakeWeixin, bound, c2c, wx  # noqa: E402
from test_talk import NOTICE, SUPPORT, Backend, Room  # noqa: E402

from channels import record  # noqa: E402
from channels.api import Refused  # noqa: E402
from channels.base import Message, Stop, decode, fetch  # noqa: E402
from channels.talk import FIRST, NO_MODEL, NOTHING, ODD, UNKNOWN  # noqa: E402

CHAT = """\
老李 2026/12/30 21:03
我上周爬了黄山
地点：黄山
小王 2026/12/30 21:04
厉害！我终于跑完了半马
明年想去潜水
"""
MINE = ["厉害！我终于跑完了半马", "明年想去潜水"]
THINGS = [{"title": "跑完了半马", "status": "done"}, {"title": "去潜水", "status": "open"}]


@pytest.fixture
def room(tmp_path, monkeypatch):
    seen = []

    async def pick(self, token, lines):
        seen.append(lines)
        if isinstance(room.things, Exception):
            raise room.things
        return room.things

    monkeypatch.setattr(Backend, "pick", pick, raising=False)
    room = Room(tmp_path).met()
    room.things, room.seen = THINGS, seen
    return room


@pytest.mark.parametrize("text", [
    "小王 2026/12/30 21:04\n跑完了\n老李 21:05\n真棒",
    "2026-12-30 21:04:01 小王(12345678)\n跑完了\n\n2026-12-30 21:05:00 老李<a@qq.com>\n真棒",
    "小王:\n跑完了\n\n老李:\n真棒",
    "小王：跑完了\n老李：真棒",
    "[21:04] 小王: 跑完了\n[21:05] 老李: 真棒",
    "小王 昨天 21:04\r\n跑完了\r\n[图片]\r\n老李 昨天 21:05\r\n真棒\r\n",
])
def test_common_ways_of_copying_a_chat(text):
    assert record.parse(text) == [("小王", "跑完了"), ("老李", "真棒")] and record.looks_like(text)


def test_ordinary_words_are_not_a_chat():
    for text in ("跑完了五公里", "今天：跑完了", "看看 https://a.b/c", "第一行\n第二行"):
        assert not record.looks_like(text), text


def test_asks_who_then_lists_then_records_only_what_was_agreed(room, tmp_path, caplog):
    caplog.set_level(logging.DEBUG)
    asked = room.say(CHAT)
    assert "哪个是你" in asked and "1. 老李" in asked and "2. 小王" in asked and room.seen == []
    listed = room.say("2")
    assert room.seen == [MINE]  # 老李的话没有交出去
    assert "1. 做过：跑完了半马" in listed and "2. 想做：去潜水" in listed and room.items() == []
    done = room.say("2")
    assert done.startswith("记下了 1 件。") and "/?id=" in done  # 每次导完都给链接
    assert room.items() == [("open", "去潜水")]
    room.talk.store.db.execute("VACUUM")
    kept = b"".join(p.read_bytes() for p in tmp_path.rglob("*") if p.is_file())
    for words in ("黄山", "半马", "老李", "小王"):
        assert words.encode() not in kept and words not in caplog.text
    assert room.talk.pending == {}


def test_my_own_name_needs_no_question_and_yes_takes_all(room):
    room.backend.names[room.talk.store.token("fake", "小明")] = "小王"
    assert "找到这些" in room.say(CHAT) and room.seen == [MINE]
    assert "没有这个编号" in room.say("7") and room.say("好").startswith("记下了 2 件。")
    assert room.items() == [("done", "跑完了半马"), ("open", "去潜水")]


def test_no_and_other_answers(room):
    room.say(CHAT)
    assert "哪个是你" in room.say("9")  # 编号不对就再问
    room.say("小王")
    assert room.say("算了") == "好，不记。" and room.items() == []
    room.say(CHAT)
    assert room.say("跑完了五公里") == "一盏灯亮了：跑完了五公里" and room.talk.pending == {}


def test_nobody_named(room):
    assert room.say("跑完了半马\n哈哈\n明年去潜水") == UNKNOWN and room.seen == []
    assert "找到这些" in room.say("都是我") and room.seen == [["跑完了半马", "哈哈", "明年去潜水"]]


def test_support_comes_before_anything_else(room):
    assert room.say(CHAT + "老李 21:10\n我不想活了") == SUPPORT
    assert room.seen == [] and room.talk.pending == {}


def test_strangers_groups_long_ones_and_no_model(room):
    first = room.say(CHAT, "新来的")
    assert first.startswith(NOTICE) and first.endswith(FIRST["chat"]) and room.seen == []
    assert "哪个是你" in room.say("阿川", "新来的")  # 不用再发一次
    room.say("不", "新来的")
    assert "私聊" in room.say(CHAT, group=True)
    assert "太长" in room.say("小王：跑\n老李：好\n" + "哈" * record.MOST)
    for things, reply in ((Refused("no_chat_model", "x"), NO_MODEL), ([], NOTHING)):
        room.things = things
        room.say(CHAT)
        assert room.say("小王") == reply and room.items() == []


def test_forgotten_after_a_while(room):
    async def go():
        room.talk.PENDING = 0.01
        await room.talk.answer(Message("p1", "小明", CHAT))
        assert room.talk.pending
        await asyncio.sleep(0.05)
        assert not room.talk.pending

    asyncio.run(go())


# ---- 平台给的文件和转发 ----

KEY = bytes(range(16))


def locked(body):
    pad = padding.PKCS7(128).padder()
    work = Cipher(algorithms.AES(KEY), modes.ECB()).encryptor()
    return work.update(pad.update(body) + pad.finalize()) + work.finalize()


def heard(tmp_path, items, files):
    """微信发来这几条消息，交给上层的是什么。"""
    bound(tmp_path, "A")
    server, found = FakeWeixin([{"msgs": [{**wx(i, ""), "item_list": item} for i, item in enumerate(items, 1)]}]), []
    plain = server.http

    async def http(request):
        if request.url.host != "wx.test":
            assert "authorization" not in request.headers  # 凭据不带去文件服务器
            return httpx.Response(200, content=files)
        return await plain(request)

    async def answer(message):
        found.append(message)

    server.http = http
    with pytest.raises(Stop):
        asyncio.run(server.channel(tmp_path).run(answer))
    return found


def file(name, key=base64.b64encode(KEY.hex().encode()).decode(), **media):
    return {"type": 4, "file_item": {"file_name": name, "media": {"encrypt_query_param": "a b", "aes_key": key, **media}}}


def test_weixin_files(tmp_path, caplog):
    raw = base64.b64encode(KEY).decode()
    found = heard(tmp_path, [
        [file("聊天.TXT")], [file("聊天.txt", raw, full_url="https://cdn.weixin.qq.com/x")], [file("照片.zip")],
        [file("a.txt", full_url="http://127.0.0.1/x")], [{"type": 2}], [{"type": 99}], [{"type": 11}],
        [{"type": 1, "text_item": {"text": "一"}}, {"type": 1, "text_item": {"text": "二"}}],
    ], locked(CHAT.encode("gb18030")))
    assert [(m.record, m.odd, m.text) for m in found] == [
        (CHAT, "", ""), (CHAT, "", ""), ("", "file", ""), ("", "lost", ""), ("", "file", ""), ("", "hidden", ""), ("", "", "一\n二"),
    ]
    assert "黄山" not in caplog.text and "黄山" not in repr(found)
    assert not [p for p in tmp_path.rglob("*") if p.is_file() and p.name not in ("weixin.json", "channels.db")]


def test_weixin_file_too_big(tmp_path):
    assert [m.odd for m in heard(tmp_path, [[file("a.txt")]], b"0" * 200_100)] == ["long"]


def test_qq_forwarded_chats_and_files(tmp_path):
    nested = {"msg_elements": [{"content": "小王：跑完了"}, {"msg_elements": [{"content": "老李：真棒"}]}]}
    url = {"content_type": "file", "url": "//files.qq.test/a", "filename": "a.txt"}
    server, found = FakeQQ([([
        c2c("m1", "[聊天记录]", message_type=102, **nested), c2c("m2", "[聊天记录]", message_type=102),
        c2c("m3", "", attachments=[url]), c2c("m4", "", attachments=[{"content_type": "image/png", "url": "x"}]),
    ], None)]), {}
    plain = server.http

    async def http(request):
        return httpx.Response(200, text=CHAT) if request.url.host == "files.qq.test" else await plain(request)

    async def answer(message):
        found[message.id] = message.record or message.odd

    server.http = http
    asyncio.run(server.run(tmp_path, lambda: len(found) == 4, answer))
    assert found == {"m1": "小王：跑完了\n老李：真棒", "m2": "hidden", "m3": CHAT, "m4": "file"}


def test_only_public_https_files_are_fetched():
    async def go(url):
        async with httpx.AsyncClient(transport=httpx.MockTransport(answer)) as http:
            return await fetch(http, url)

    def answer(request):
        if request.url.path == "/away":
            return httpx.Response(302, headers={"location": "http://127.0.0.1/secret"})
        return httpx.Response(200, content=b"ok")

    assert asyncio.run(go("https://a.qq.com/x")) == b"ok"
    for url in ("http://a.qq.com/x", "https://127.0.0.1/x", "https://[::1]/x", "https://localhost/x", "https://mac.local/x", "https://a.qq.com/away"):
        with pytest.raises(ValueError):
            asyncio.run(go(url))
    assert decode("\ufeff好".encode()) == "好" == decode("好".encode("utf-16"))
    with pytest.raises(UnicodeError):
        decode(b"PK\0\0")


def test_every_odd_reply_exists(room):
    for i, (odd, reply) in enumerate(ODD.items()):
        assert asyncio.run(room.talk.answer(Message(f"o{i}", "路人", "", odd=odd))) == reply
    assert room.talk.store.token("fake", "路人") is None
