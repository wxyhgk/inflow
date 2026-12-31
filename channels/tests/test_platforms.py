"""用本机的假平台服务端检查收发、重连、过期和绑定。不连任何真实平台。"""

import asyncio
import json
import logging
import sys
from pathlib import Path

import httpx
import pytest
from websockets.asyncio.server import serve

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from channels.base import Stop  # noqa: E402
from channels.platforms import qq, weixin  # noqa: E402

FAST = 0.001


async def until(condition, seconds=5):
    async with asyncio.timeout(seconds):
        while not condition():
            await asyncio.sleep(0.005)


async def echo(message):
    return f"收到{'（群）' if message.group else ''}：{message.text.strip()}"


# ---- QQ ----


class FakeQQ:
    """每次连接按 script 里的一步行事：发哪些事件，然后用什么关闭码断开（None 表示保持）。"""

    def __init__(self, script):
        self.script, self.entered, self.beats, self.sent, self.tokens, self.errors = script, [], [], [], 0, []

    async def http(self, request):
        body = json.loads(request.content or b"{}")
        if request.url.path == "/app/getAppAccessToken":
            self.tokens += 1
            if body != {"appId": "1", "clientSecret": "s"}:
                return httpx.Response(200, json={"code": 100016, "message": "invalid appid or secret"})
            return httpx.Response(200, json={"access_token": f"T{self.tokens}", "expires_in": "7200"})
        assert request.headers["Authorization"].startswith("QQBot T")
        if self.errors:
            return httpx.Response(400, json={"err_code": self.errors.pop(0), "message": "x"})
        if request.url.path == "/gateway":
            return httpx.Response(200, json={"url": self.url})
        self.sent.append((request.url.path, body))
        return httpx.Response(200, json={"id": "r"})

    async def ws(self, ws):
        events, code = self.script[min(len(self.entered), len(self.script) - 1)]
        await ws.send(json.dumps({"op": 10, "d": {"heartbeat_interval": 20}}))
        hello = json.loads(await ws.recv())
        self.entered.append(hello)
        if hello["op"] == 2:
            await ws.send(json.dumps({"op": 0, "s": 1, "t": "READY", "d": {"session_id": "S"}}))
        for i, (kind, d) in enumerate(events, 2):
            await ws.send(json.dumps({"op": 0, "s": i, "t": kind, "d": d}))
        if code:
            return await ws.close(code)
        async for raw in ws:
            self.beats.append(json.loads(raw))
            await ws.send(json.dumps({"op": 11}))

    async def run(self, tmp_path, condition, answer=echo, secret="s"):
        (tmp_path / "qq.json").write_text(json.dumps({"app_id": "1", "app_secret": secret}))
        async with serve(self.ws, "127.0.0.1", 0) as server:
            self.url = f"ws://127.0.0.1:{server.sockets[0].getsockname()[1]}"
            channel = qq.Platform(tmp_path, "https://qq.test", httpx.MockTransport(self.http), FAST)
            running = asyncio.create_task(channel.run(answer))
            waiting = asyncio.create_task(until(condition))
            await asyncio.wait({running, waiting}, return_when=asyncio.FIRST_COMPLETED)
            running.cancel() if waiting.done() else waiting.cancel()
            for result in await asyncio.gather(running, waiting, return_exceptions=True):
                if isinstance(result, Exception):
                    raise result


def c2c(id, text, person="U1", **more):
    return "C2C_MESSAGE_CREATE", {"id": id, "author": {"user_openid": person}, "content": text, "message_type": 0, **more}


def at(id, text, person="M1"):
    author = {"member_openid": person}
    return "GROUP_AT_MESSAGE_CREATE", {"id": id, "author": author, "group_openid": "G", "content": text, "message_type": 0}


def test_qq_replies_to_the_right_chat_and_only_when_mentioned(tmp_path, caplog):
    caplog.set_level(logging.INFO)
    overheard = ("GROUP_MESSAGE_CREATE", at("m3", "闲聊")[1])
    server = FakeQQ([([c2c("m1", "你好"), at("m2", " 在吗 "), overheard, c2c("m4", "", message_type=104)], None)])
    asyncio.run(server.run(tmp_path, lambda: len(server.sent) == 2 and len(server.beats) >= 2))
    assert sorted(server.sent, key=lambda s: s[1]["msg_id"]) == [
        ("/v2/users/U1/messages", {"msg_type": 0, "content": "收到：你好", "msg_id": "m1", "msg_seq": 1}),
        ("/v2/groups/G/messages", {"msg_type": 0, "content": "收到（群）：在吗", "msg_id": "m2", "msg_seq": 1}),
    ]
    assert server.entered[0]["d"] == {"token": "QQBot T1", "intents": 1 << 25, "shard": [0, 1], "properties": {}}
    assert server.beats[0] == {"op": 1, "d": 5}
    shown = "".join(r.getMessage() for r in caplog.records if r.name.startswith("channels"))
    assert shown and not any(secret in shown for secret in ("U1", "M1", "T1", "你好"))


def test_qq_resumes_or_identifies_again_as_the_close_code_says(tmp_path):
    server = FakeQQ([([c2c("m1", "一")], 4009), ([c2c("m2", "二")], 4006), ([c2c("m3", "三")], None)])
    asyncio.run(server.run(tmp_path, lambda: len(server.sent) == 3))
    assert [e["op"] for e in server.entered] == [2, 6, 2]
    assert server.entered[1]["d"] == {"token": "QQBot T1", "session_id": "S", "seq": 2}


def test_qq_stops_when_retrying_is_pointless(tmp_path):
    with pytest.raises(Stop, match="封禁"):
        asyncio.run(FakeQQ([([], 4915)]).run(tmp_path, lambda: False))
    with pytest.raises(Stop, match="AppSecret"):
        asyncio.run(FakeQQ([([], None)]).run(tmp_path, lambda: False, secret="wrong"))


def test_qq_retries_only_what_the_docs_allow(tmp_path):
    server = FakeQQ([([], None)])
    server.errors = [50055001, 40011027]
    asyncio.run(server.run(tmp_path, lambda: server.entered))
    assert server.tokens == 2  # 令牌过期才换新的
    server = FakeQQ([([], None)])
    server.errors = [11253]
    with pytest.raises(Stop, match="IP 白名单"):
        asyncio.run(server.run(tmp_path, lambda: False))


# ---- 微信 ----


class FakeWeixin:
    def __init__(self, polls=(), statuses=()):
        self.polls, self.statuses, self.calls = list(polls), list(statuses), []

    async def http(self, request):
        name = request.url.path.removeprefix("/ilink/bot/")
        body = json.loads(request.content or b"{}")
        self.calls.append((name, body, request))
        if name == "getupdates":
            step = self.polls.pop(0) if self.polls else {"ret": -14}
            if isinstance(step, Exception):
                raise step
            return httpx.Response(200, json=step)
        if name == "get_bot_qrcode":
            return httpx.Response(200, json={"qrcode": "Q", "qrcode_img_content": "https://liteapp.test/q"})
        if name == "get_qrcode_status":
            return httpx.Response(200, json=self.statuses.pop(0))
        return httpx.Response(200, json={"ret": 0, "message_id": 9})

    def named(self, name):
        return [body for n, body, _ in self.calls if n == name]

    def channel(self, folder):
        return weixin.Platform(folder, "https://wx.test", httpx.MockTransport(self.http), FAST)


def bound(folder, *people):
    accounts = [
        {"bot_token": f"B{p}", "ilink_bot_id": f"bot-{p}", "baseurl": "https://wx.test", "ilink_user_id": p}
        for p in people
    ]
    (folder / "weixin.json").write_text(json.dumps({"accounts": accounts}))


def wx(id, text, person="A", **more):
    return {"message_id": id, "from_user_id": person, "message_type": 1, "context_token": f"c{id}",
            "item_list": [{"type": 1, "text_item": {"text": text}}], **more}


def test_weixin_receives_replies_and_survives_failures(tmp_path):
    bound(tmp_path, "A")
    voice = {**wx(5, ""), "item_list": [{"type": 3, "voice_item": {"text": "语音"}}]}
    server = FakeWeixin([
        {"ret": 0, "msgs": [wx(1, "你好"), wx(2, "群里", group_id="G"), wx(3, "陌生人", "X")], "get_updates_buf": "p1"},
        httpx.ReadTimeout("等满了"), httpx.ConnectError("断了"), {"ret": 1},
        {"msgs": [wx(4, "自己", message_type=2), voice]},
    ])
    with pytest.raises(Stop, match="过期"):
        asyncio.run(server.channel(tmp_path).run(echo))
    sent = [b["msg"] for b in server.named("sendmessage")]
    assert [(m["to_user_id"], m["context_token"], m["item_list"][0]["text_item"]["text"]) for m in sent] == [
        ("A", "c1", "收到：你好"), ("A", "c5", "收到：语音"),
    ]
    assert (sent[0]["message_type"], sent[0]["message_state"], sent[0]["from_user_id"]) == (2, 2, "")
    assert sent[0]["client_id"] != sent[1]["client_id"]
    assert [b["get_updates_buf"] for b in server.named("getupdates")] == ["", "p1", "p1", "p1", "p1", "p1"]
    headers = server.calls[1][2].headers
    assert headers["Authorization"] == "Bearer BA" and headers["iLink-App-ClientVersion"] == "132106"
    assert server.calls[0][0] == "msg/notifystart" and server.calls[-1][0] == "msg/notifystop"


def test_weixin_accounts_answer_with_their_own_bot(tmp_path):
    bound(tmp_path, "A", "B")
    server = FakeWeixin()
    waiting = {"Bearer BA": [{"msgs": [wx(1, "甲")]}], "Bearer BB": [{"msgs": [wx(2, "乙", "B")]}]}
    plain = server.http

    async def by_account(request):
        if request.url.path.endswith("getupdates"):
            server.polls = waiting[request.headers["Authorization"]][:1]
            waiting[request.headers["Authorization"]] = []
        return await plain(request)

    server.http = by_account
    with pytest.raises(Stop):
        asyncio.run(server.channel(tmp_path).run(echo))
    sent = {(r.headers["Authorization"], b["msg"]["to_user_id"]) for n, b, r in server.calls if n == "sendmessage"}
    assert sent == {("Bearer BA", "A"), ("Bearer BB", "B")}


def test_weixin_login_with_pin_and_a_refreshed_code(tmp_path, monkeypatch, capsys):
    bound(tmp_path, "A")
    monkeypatch.setattr("builtins.input", lambda _: "42")
    confirmed = {"status": "confirmed", "bot_token": "NEW", "ilink_bot_id": "b", "baseurl": "https://wx.test"}
    server = FakeWeixin(statuses=[
        {"status": "wait"}, {"status": "expired"}, {"status": "need_verifycode"}, {"status": "scaned"},
        {**confirmed, "ilink_user_id": "C"},
    ])
    asyncio.run(server.channel(tmp_path).login())
    asked = [dict(r.url.params) for n, _, r in server.calls if n == "get_qrcode_status"]
    assert [a.get("verify_code") for a in asked] == [None, None, None, "42", None]
    saved = json.loads((tmp_path / "weixin.json").read_text())["accounts"]
    assert [a["ilink_user_id"] for a in saved] == ["A", "C"]
    assert (tmp_path / "weixin.json").stat().st_mode & 0o777 == 0o600
    assert "NEW" not in capsys.readouterr().out


def test_weixin_needs_binding_first(tmp_path):
    with pytest.raises(Stop, match="--login"):
        asyncio.run(FakeWeixin().channel(tmp_path).run(echo))
