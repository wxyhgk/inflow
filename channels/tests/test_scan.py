"""扫码、热加载、记进自己的清单。平台都是假的，不联网。"""

import asyncio
import base64
import io
import json
import logging
import os
import sys
from pathlib import Path

import httpx
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from cryptography.hazmat.primitives.ciphers.aead import AESGCM  # noqa: E402
from test_platforms import FakeWeixin, bound, until, wx  # noqa: E402
from test_talk import Backend  # noqa: E402

from channels import hub  # noqa: E402
from channels.platforms import qq, weixin  # noqa: E402
from channels.store import Store  # noqa: E402
from channels.talk import Talk  # noqa: E402

FAST = 0.001


def confirmed(person):
    return {"status": "confirmed", "bot_token": f"SECRET-{person}", "ilink_bot_id": f"bot-{person}",
            "baseurl": "https://wx.test", "ilink_user_id": person}


class Phone(FakeWeixin):
    """假的 iLink。每张码的进展按 steps 走；绑定后，inbox 里的消息发给对应的号。"""

    def __init__(self, steps):
        super().__init__()
        self.steps, self.codes, self.inbox = steps, 0, {}

    async def http(self, request):
        name = request.url.path.removeprefix("/ilink/bot/")
        if name == "get_bot_qrcode":
            self.calls.append((name, json.loads(request.content), request))
            self.codes += 1
            return httpx.Response(200, json={"qrcode": f"Q{self.codes}", "qrcode_img_content": f"https://liteapp.test/{self.codes}"})
        if name == "get_qrcode_status":
            self.calls.append((name, {}, request))
            steps = self.steps[int(request.url.params["qrcode"][1:]) - 1]
            return httpx.Response(200, json=steps.pop(0) if len(steps) > 1 else steps[0])
        if name == "getupdates":
            await asyncio.sleep(FAST)
            waiting = self.inbox.pop(request.headers["Authorization"], [])
            return httpx.Response(200, json={"ret": 0, "msgs": waiting})
        return await super().http(request)


class Room:
    """一个真的 Hub，管道换成内存里的。"""

    def __init__(self, folder, phone):
        self.folder, self.phone = folder, phone
        self.store, self.backend = Store(folder / "channels.db"), Backend()
        channel = weixin.Platform(folder, "https://wx.test", httpx.MockTransport(phone.http), FAST)
        channel.look = FAST
        self.hub = hub.Hub({"weixin": channel}, self.store)
        self.talk = Talk(self.backend, self.store, "weixin", "微信")
        self.source, self.out = None, io.StringIO()

    def play(self, story):
        async def go():
            self.source = asyncio.StreamReader()
            running = asyncio.create_task(self.hub.run({"weixin": self.talk.answer}, self.source, self.out))
            try:
                await story(self)
            finally:
                self.source.feed_eof()
                await asyncio.wait_for(running, 5)

        asyncio.run(go())
        self.store.close()
        return self

    async def ask(self, **question):
        before = len(self.out.getvalue().splitlines())
        self.source.feed_data(json.dumps({"id": before, **question}).encode() + b"\n")
        await until(lambda: len(self.out.getvalue().splitlines()) > before)
        return json.loads(self.out.getvalue().splitlines()[-1])

    async def see(self, who, state):
        async with asyncio.timeout(5):
            while (found := await self.ask(do="look", who=who))["state"] != state:
                await asyncio.sleep(FAST)
            return found

    async def scan(self, who, token=None):
        await self.ask(do="start", who=who, platform="weixin", token=token)

    def said(self):
        return [b["msg"]["item_list"][0]["text_item"]["text"] for b in self.phone.named("sendmessage")]


def test_each_step_shows_and_the_credentials_stay_inside(tmp_path, caplog, capfd):
    caplog.set_level(logging.DEBUG)
    phone = Phone([[{"status": "wait"}, {"status": "need_verifycode"}, {"status": "need_verifycode"}, {"status": "scaned"}, confirmed("A")]])

    async def story(room):
        assert (await room.ask(do="look", who="7"))["state"] == "none"
        await room.scan("7", "TOKEN-7")
        assert (await room.see("7", "pin"))["note"] == ""
        await room.ask(do="digits", who="7", digits="11")
        async with asyncio.timeout(5):
            while "不对" not in (await room.ask(do="look", who="7"))["note"]:
                await asyncio.sleep(FAST)
        await room.ask(do="digits", who="7", digits="42")
        done = await room.see("7", "done")
        assert set(done) == {"id", "platform", "state", "url", "note"} and done["url"] == ""

    room = Room(tmp_path, phone).play(story)
    tried = [r.url.params.get("verify_code") for n, _, r in phone.calls if n == "get_qrcode_status"]
    assert tried == [None, None, "11", "42", None]
    everything = room.out.getvalue() + "".join(capfd.readouterr()) + "".join(
        r.getMessage() for r in caplog.records if r.name.startswith("channels"))
    assert "新接上" in everything and not any(s in everything for s in ("SECRET", "TOKEN-7", "bot-A"))
    assert (tmp_path / "weixin.json").stat().st_mode & 0o777 == 0o600


def test_expired_blocked_and_offline(tmp_path):
    phone = Phone([[{"status": "expired"}], [{"status": "verify_code_blocked"}], [{"status": "wait"}], [{"status": "binded_redirect"}]])

    async def story(room):
        await room.scan("1")
        await room.see("1", "expired")
        await room.scan("1")
        await room.see("1", "expired")
        await room.scan("1")
        assert (await room.see("1", "waiting"))["url"] == "https://liteapp.test/3"
        await room.scan("1")
        assert "已经接过" in (await room.see("1", "failed"))["note"]
        # 连不上
        room.hub.channels["weixin"].transport = httpx.MockTransport(lambda r: (_ for _ in ()).throw(httpx.ConnectError("x")))
        await room.scan("1")
        assert "网络" in (await room.see("1", "failed"))["note"]

    Room(tmp_path, phone).play(story)
    assert not (tmp_path / "weixin.json").exists()


def test_new_accounts_are_heard_without_a_restart_and_go_to_their_own_lists(tmp_path):
    phone = Phone([[confirmed("A")], [confirmed("B")], [confirmed("C")]])

    async def story(room):
        ming, hong = await room.backend.join("小明"), await room.backend.join("小红")
        await asyncio.gather(room.scan("1", ming), room.scan("2", hong))
        await asyncio.gather(room.see("1", "done"), room.see("2", "done"))
        await room.scan("9-guest")  # 现场没加入的人
        await room.see("9-guest", "done")
        for person in "ABC":
            phone.inbox[f"Bearer SECRET-{person}"] = [wx(f"m{person}", f"跑完了{person}公里", person)]
        await until(lambda: len(room.said()) == 3)
        who = {p: room.store.token("weixin", p) for p in "ABC"}
        assert {who["A"], who["B"]} == {ming, hong}
        lists = room.backend.people
        assert [t for _, t in lists[who["A"]]] == ["跑完了A公里"] and [t for _, t in lists[who["B"]]] == ["跑完了B公里"]
        assert who["C"] not in (ming, hong) and lists[who["C"]] == []  # 陌生人先看到告知，还没有记
        assert room.backend.names[who["C"]].startswith("微信朋友")
        phone.inbox["Bearer SECRET-A"] = [wx("n1", "叫我大明", "A")]
        await until(lambda: len(room.said()) == 4)
        assert "好，大明" in room.said()[-1] and room.store.token("weixin", "A") == ming  # 还是网页上的那个人
        assert room.backend.names[ming] == "大明" and len(lists[ming]) == 1

    Room(tmp_path, phone).play(story)


def test_binding_again_moves_to_the_new_person_and_replaces_the_old_connection(tmp_path):
    phone = Phone([[confirmed("A")], [{**confirmed("A"), "bot_token": "SECRET-NEW"}]])

    async def story(room):
        first, second = await room.backend.join("小明"), await room.backend.join("小红")
        await room.scan("1", first)
        await room.see("1", "done")
        await room.scan("2", second)
        await room.see("2", "done")
        phone.inbox["Bearer SECRET-NEW"] = [wx("m1", "跑完了五公里", "A")]
        await until(lambda: room.said())
        assert room.backend.people[first] == [] and len(room.backend.people[second]) == 1

    Room(tmp_path, phone).play(story)
    assert [a["bot_token"] for a in json.loads((tmp_path / "weixin.json").read_text())["accounts"]] == ["SECRET-NEW"]
    assert all(body == {"local_token_list": []} for n, body, _ in phone.calls if n == "get_bot_qrcode")


def test_one_expired_account_does_not_stop_the_others(tmp_path):
    bound(tmp_path, "X", "A")
    phone = Phone([])
    plain = phone.http

    async def http(request):
        if request.url.path.endswith("getupdates") and request.headers["Authorization"] == "Bearer BX":
            return httpx.Response(200, json={"errcode": -14})
        return await plain(request)

    phone.http = http

    async def story(room):
        phone.inbox["Bearer BA"] = [wx("m1", "你好", "A")]
        await until(lambda: room.said())

    Room(tmp_path, phone).play(story)


# ---- QQ ----


class Portal:
    """假的 q.qq.com。"""

    def __init__(self, *statuses, **more):
        self.statuses, self.more, self.key = list(statuses), more, None

    async def http(self, request):
        assert request.headers["accept"] == "application/json"
        body = json.loads(request.content)
        if request.url.path == "/lite/create_bind_task":
            self.key = base64.b64decode(body["key"])
            return httpx.Response(200, json={"retcode": 0, "data": {"task_id": "T-1"}})
        assert request.url.path == "/lite/poll_bind_result" and body == {"task_id": "T-1"}
        data = {"status": self.statuses.pop(0)}
        if data["status"] == 2:
            iv = os.urandom(12)
            sealed = base64.b64encode(iv + AESGCM(self.key).encrypt(iv, b"QQ-SECRET", None)).decode()
            data |= {"bot_appid": 102, "bot_encrypt_secret": sealed, "user_openid": "U1"} | self.more
        return httpx.Response(200, json={"retcode": 0, "data": data})


def bind(folder, portal):
    channel = qq.Platform(folder, transport=httpx.MockTransport(portal.http), pause=FAST)
    scan = hub.Scan()
    return channel, scan, lambda: asyncio.run(channel.bind(scan))


def test_qq_scan_gives_a_bot_that_belongs_to_the_one_who_scanned(tmp_path):
    channel, scan, go = bind(tmp_path, Portal(1, 1, 2))
    account = go()
    assert scan.url == "https://q.qq.com/qqbot/openclaw/connect.html?task_id=T-1&_wv=2"
    assert account == {"app_id": "102", "app_secret": "QQ-SECRET", "user_openid": "U1"} and channel.owner_of(account) == "U1"
    (tmp_path / "qq.json").write_text(json.dumps({"app_id": "1", "app_secret": "s"}))
    channel.save(account)
    channel.save({**account, "app_secret": "NEW"})
    assert {k: a["app_secret"] for k, a in channel._accounts().items()} == {"1": "s", "102": "NEW"}
    assert (tmp_path / "qq-bots.json").stat().st_mode & 0o777 == 0o600


def test_qq_expired_or_nobody_named(tmp_path):
    with pytest.raises(hub.Expired):
        bind(tmp_path, Portal(1, 3))[2]()
    with pytest.raises(hub.Stop, match="谁扫的"):
        bind(tmp_path, Portal(2, user_openid=""))[2]()
