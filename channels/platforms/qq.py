"""QQ 官方机器人（API v2，WebSocket）。只处理单聊和群里 @ 机器人的消息。

依据官方文档（2026-12-31 查阅）：
https://bot.q.qq.com/wiki/develop/api-v2/dev-prepare/access-token.html
https://bot.q.qq.com/wiki/develop/api-v2/dev-prepare/api-call-guide.html
https://bot.q.qq.com/wiki/develop/api-v2/dev-prepare/event-emit/websocket.html
https://bot.q.qq.com/wiki/develop/api-v2/server-inter/message/overview.html
https://bot.q.qq.com/wiki/develop/api-v2/autogen/event/c2c_message_create.html
扫码连接在 https://bot.q.qq.com/wiki/agent-qqbot/ 里有介绍，接口照官方 Python SDK 的 onboard.py：
https://github.com/tencent-connect/qqbot-agent-sdk

两种接法，可以同时用：每人扫码接自己的机器人（存在 qq-bots.json），或者手工填一个大家共用的（qq.json）。
聊天记录：文档里 message_type 102 是聊天记录，但没有写内容和说话的人放在哪里。这里只取 msg_elements 的文字，
取不到就直说；.txt 文件从 attachments 取。
没有做：分片、Webhook、发富媒体、主动消息。群成员和单聊用户的标识不同，同一个人会算作两个人。
"""

import asyncio
import base64
import importlib.util
import json
import logging
import random
import secrets
import time
from pathlib import Path
from urllib.parse import quote

import httpx
from websockets.asyncio.client import connect
from websockets.exceptions import WebSocketException

from ..base import Answer, Backoff, Channel, Expired, Message, Scan, Stop, decode, fetch, read_secrets, write_secrets

log = logging.getLogger("channels.qq")

API = "https://api.bot.qq.com"
INTENTS = 1 << 25  # GROUP_AND_C2C_EVENT
PORTAL = "https://q.qq.com"
PENDING, COMPLETED, EXPIRED = 1, 2, 3  # 扫码的进展；没有「已扫」这一步
TEXT, RECORD, QUOTE = 0, 102, 103  # message_type：普通文本、聊天记录、引用消息
IDENTIFY_AGAIN = {4006, 4007, *range(4900, 4914)}
GIVE_UP = {
    4001: "无效的 opcode", 4002: "无效的 payload", 4010: "无效的分片", 4011: "需要分片", 4012: "无效的版本",
    4013: "无效的 intent", 4014: "没有单聊和群聊事件的权限", 4914: "机器人已下架", 4915: "机器人已封禁",
}
BAD_SECRET = {10004, 100007, 100016}
TOKEN_EXPIRED = 40011027
ALREADY_SENT = 40054005  # 同一个 msg_id + msg_seq 已经发出过：重试之前那次其实成功了
STEADY = 60  # 连上这么久才算稳定，之后断线从头退避


class Failed(Exception):
    def __init__(self, code: int, message: str = ""):
        super().__init__(f"错误码 {code}")
        self.code, self.message = code, message

    @property
    def temporary(self) -> bool:
        return self.code // 10_000_000 == 5 or self.code in (429, 100001, TOKEN_EXPIRED, *range(500, 600))


class Platform(Channel):
    name = "qq"
    label = "QQ"
    scannable = importlib.util.find_spec("cryptography") is not None  # 扫码拿到的密钥要解密

    def __init__(self, data: Path, api: str = API, transport: httpx.AsyncBaseTransport | None = None, pause: float = 1,
                 portal: str = PORTAL):
        super().__init__(data)
        self.api, self.transport, self.pause, self.portal = api, transport, pause, portal
        self.manual, self.scanned = data / "qq.json", data / "qq-bots.json"

    def _http(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(timeout=15, transport=self.transport)

    def _accounts(self) -> dict[str, dict]:
        found = {}
        if self.manual.exists() or not (self.forever or self.scanned.exists()):
            one = read_secrets(self.manual, {"app_id": "机器人 AppID", "app_secret": "AppSecret"})
            found[str(one["app_id"])] = one
        if self.scanned.exists():
            found |= {a["app_id"]: a for a in read_secrets(self.scanned, {"accounts": "…"})["accounts"]}
        return found

    async def run(self, answer: Answer) -> None:
        async with self._http() as http:
            await self._serve(self._accounts, lambda account: Bot(self, http, account).run(answer))

    # ---- 扫码 ----

    def owner_of(self, account: dict) -> str:
        return account["user_openid"]

    def save(self, account: dict) -> None:
        old = read_secrets(self.scanned, {"accounts": "…"})["accounts"] if self.scanned.exists() else []
        write_secrets(self.scanned, {"accounts": [*(a for a in old if a["app_id"] != account["app_id"]), account]})

    async def bind(self, scan: Scan) -> dict:
        """用手机 QQ 扫，选一个自己的机器人，拿到它的 AppID 和 AppSecret。密钥用这里生成的钥匙加密传回来。"""
        key = secrets.token_bytes(32)
        async with self._http() as http:
            try:
                task = (await self._portal(http, "create_bind_task", {"key": base64.b64encode(key).decode()}))["task_id"]
            except (httpx.HTTPError, Failed, KeyError) as error:
                log.warning("拿不到 QQ 的二维码：%s", type(error).__name__)
                raise Stop("拿不到 QQ 的二维码，看看网络，再换一张。") from None
            scan.show(f"{self.portal}/qqbot/openclaw/connect.html?task_id={quote(str(task), safe='')}&_wv=2")
            while True:
                await asyncio.sleep(self.pause * 2)
                try:
                    found = await self._portal(http, "poll_bind_result", {"task_id": task})
                except (httpx.HTTPError, Failed):
                    continue  # 和官方一样，下一轮再问
                if found.get("status") == EXPIRED:
                    raise Expired
                if found.get("status") == COMPLETED:
                    break
        if not (found.get("bot_appid") and found.get("bot_encrypt_secret")):
            raise Stop("QQ 返回的信息不完整，没有保存。")
        if not found.get("user_openid"):  # 不知道是谁扫的，就可能记进别人的清单
            raise Stop("QQ 没有说是谁扫的码，没有保存。")
        return {
            "app_id": str(found["bot_appid"]),
            "app_secret": _unlock(found["bot_encrypt_secret"], key),
            "user_openid": found["user_openid"],
        }

    async def _portal(self, http: httpx.AsyncClient, name: str, body: dict) -> dict:
        # 少了 Accept 会拿到一个验证页面，不是 JSON
        r = await http.post(f"{self.portal}/lite/{name}", json=body, headers={"Accept": "application/json"})
        r.raise_for_status()
        found = _json(r)
        if found.get("retcode") != 0 or not isinstance(found.get("data"), dict):
            raise Failed(found.get("retcode") or -1)
        return found["data"]


def _unlock(sealed: str, key: bytes) -> str:
    """AES-256-GCM：前 12 字节是 IV，最后 16 字节是校验。"""
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    raw = base64.b64decode(sealed)
    return AESGCM(key).decrypt(raw[:12], raw[12:], None).decode()


def _forwarded(d: dict) -> str:
    """聊天记录里的文字，一层层取出来。"""
    said = []
    for element in d.get("msg_elements") or []:
        said += [element.get("content") or "", _forwarded(element)]
    return "\n".join(text for text in said if text.strip())


class Bot:
    """一个机器人的连接。"""

    def __init__(self, platform: Platform, http: httpx.AsyncClient, account: dict):
        self.api, self.pause, self.http, self.secrets = platform.api, platform.pause, http, account
        self.token, self.token_until = "", 0.0
        self.token_lock = asyncio.Lock()
        self.session: str | None = None
        self.seq: int | None = None
        self.working: set[asyncio.Task] = set()

    async def run(self, answer: Answer) -> None:
        backoff = Backoff(self.pause)
        while True:
            started = time.monotonic()
            try:
                code = await self._connect(answer)
                if code in GIVE_UP:
                    raise Stop(f"QQ 拒绝连接（{code}）：{GIVE_UP[code]}。请到 q.qq.com 的机器人管理端查看。")
                if code in IDENTIFY_AGAIN:
                    self.session = None
                log.info("连接断开（%s），准备重连", code)
            except (OSError, httpx.HTTPError, WebSocketException, Failed) as error:
                log.warning("连接失败：%s", error if isinstance(error, Failed) else type(error).__name__)
            if time.monotonic() - started > STEADY:
                backoff.reset()
            await backoff.wait()

    # ---- 收 ----

    async def _connect(self, answer: Answer) -> int | None:
        """连上网关，一直收到断开为止，返回关闭码。"""
        try:
            gateway = (await self._call("GET", "/gateway"))["url"]
        except Failed as error:
            if error.temporary:
                raise
            raise Stop(
                f"QQ 不给连接地址（{error.code} {error.message}）。请到管理端核对机器人状态和 IP 白名单。"
            ) from None
        # 心跳用平台自己的 op 1，不用 WebSocket 的 ping
        async with connect(gateway, open_timeout=15, ping_interval=None) as ws:
            beat, self.acked = None, True
            try:
                async for raw in ws:
                    payload = json.loads(raw)
                    op, d = payload.get("op"), payload.get("d")
                    if op == 10:
                        beat = asyncio.create_task(self._beat(ws, d["heartbeat_interval"] / 1000))
                        await self._enter(ws)
                    elif op == 0:
                        self.seq = payload.get("s", self.seq)
                        self._event(payload.get("t"), d, answer)
                    elif op == 11:
                        self.acked = True
                    elif op == 1:
                        await self._send(ws, 1, self.seq)
                    elif op == 7:
                        break
                    elif op == 9:
                        self.session = None
                        break
            except WebSocketException:
                pass  # 关闭码在下面读
            finally:
                if beat:
                    beat.cancel()
        # 主动退出循环时关闭码是我们自己发的 1000，不代表平台的意思
        return ws.protocol.close_code

    async def _enter(self, ws) -> None:
        token = f"QQBot {await self._access_token()}"
        if self.session:
            await self._send(ws, 6, {"token": token, "session_id": self.session, "seq": self.seq})
        else:
            self.seq = None
            await self._send(ws, 2, {"token": token, "intents": INTENTS, "shard": [0, 1], "properties": {}})

    async def _beat(self, ws, seconds: float) -> None:
        try:
            while True:
                await asyncio.sleep(seconds)
                if not self.acked:
                    log.info("心跳没有回应")
                    await ws.close(4000)
                    return
                self.acked = False
                await self._send(ws, 1, self.seq)
        except WebSocketException:
            pass  # 收消息的循环会处理断线

    @staticmethod
    async def _send(ws, op: int, d) -> None:
        await ws.send(json.dumps({"op": op, "d": d}))

    def _event(self, kind: str | None, d, answer: Answer) -> None:
        if kind == "READY":
            self.session = d["session_id"]
            log.info("已连上 QQ")
        elif kind == "RESUMED":
            log.info("已恢复 QQ 连接")
        elif kind in ("C2C_MESSAGE_CREATE", "GROUP_AT_MESSAGE_CREATE"):
            task = asyncio.create_task(self._handle(kind, d, answer))  # 不挡住心跳和别人的消息
            self.working.add(task)
            task.add_done_callback(self.working.discard)

    async def _handle(self, kind: str, d: dict, answer: Answer) -> None:
        try:
            author = d["author"]
            if author.get("bot") or d.get("message_type", TEXT) not in (TEXT, RECORD, QUOTE):
                return
            text, about = d.get("content") or "", await self._attached(d)
            if not (text.strip() or about):
                return
            if group := kind == "GROUP_AT_MESSAGE_CREATE":
                person = f"{d['group_openid']}:{author['member_openid']}"
                path = f"/v2/groups/{quote(d['group_openid'], safe='')}/messages"
            else:
                person = author["user_openid"]
                path = f"/v2/users/{quote(person, safe='')}/messages"
            reply = await answer(Message(d["id"], person, text, group, **about))
            if reply:
                await self._call("POST", path, {"msg_type": 0, "content": reply, "msg_id": d["id"], "msg_seq": 1})
        except Failed as error:
            log.warning("回复没有发出去：%s", error)
        except Exception as error:  # 一条消息出错不影响别的；只记类型，免得带出内容
            log.error("处理消息时出错：%s", type(error).__name__)

    async def _attached(self, d: dict) -> dict:
        """转发的聊天记录，或者 .txt 文件；别的附件只说读不了。"""
        if d.get("message_type") == RECORD:
            found = _forwarded(d)
            return {"record": found} if found else {"odd": "hidden"}
        files = d.get("attachments") or []
        if d.get("message_type", TEXT) != TEXT or not files:
            return {}
        file = next((f for f in files if str(f.get("filename", "")).lower().endswith(".txt")), None)
        if file is None:
            return {} if (d.get("content") or "").strip() else {"odd": "file"}
        try:
            url = str(file.get("url") or "")
            return {"record": decode(await fetch(self.http, f"https:{url}" if url.startswith("//") else url)) or " "}
        except OverflowError:
            return {"odd": "long"}
        except UnicodeError:
            return {"odd": "file"}
        except (httpx.HTTPError, KeyError, ValueError) as error:
            log.warning("文件没有取下来：%s", type(error).__name__)
            return {"odd": "lost"}

    # ---- 发 ----

    async def _access_token(self, renew: bool = False) -> str:
        """有效期最后 60 秒内才换得到新的，旧的在这 60 秒里仍然能用。"""
        async with self.token_lock:
            if renew or time.monotonic() > self.token_until - 50:
                r = await self.http.post(
                    f"{self.api}/app/getAppAccessToken",
                    json={"appId": str(self.secrets["app_id"]), "clientSecret": self.secrets["app_secret"]},
                )
                found = _json(r)
                if "access_token" not in found:
                    code = int(found.get("code") or r.status_code)
                    if code in BAD_SECRET:
                        raise Stop(f"QQ 不认这组 AppID 和 AppSecret（{code}），请核对 qq.json，或者重新扫码。")
                    raise Failed(code)
                self.token = found["access_token"]
                self.token_until = time.monotonic() + float(found["expires_in"])
            return self.token

    async def _call(self, method: str, path: str, body: dict | None = None) -> dict:
        """只重试文档允许重试的错误，最多三次；重发时 msg_id 和 msg_seq 不变，平台会去重。"""
        renew = False
        for left in (2, 1, 0):
            headers = {"Authorization": f"QQBot {await self._access_token(renew)}"}
            try:
                r = await self.http.request(method, self.api + path, json=body, headers=headers)
            except httpx.TransportError:
                if not left:
                    raise
            else:
                found = _json(r)
                code = int(found.get("err_code") or found.get("code") or (0 if r.is_success else r.status_code))
                if code in (0, ALREADY_SENT):
                    return found
                renew = code == TOKEN_EXPIRED
                if not left or not (renew or code // 10_000_000 == 5):
                    raise Failed(code, str(found.get("message", "")))
            await asyncio.sleep(self.pause * 2 ** (2 - left) * random.uniform(1, 1.5))
        raise AssertionError


def _json(r: httpx.Response) -> dict:
    try:
        found = r.json()
    except ValueError:
        return {}
    return found if isinstance(found, dict) else {}
