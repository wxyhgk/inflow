"""微信 ClawBot（腾讯 iLink 协议），直接用它的 HTTP 接口，不经过 OpenClaw。

依据腾讯官方仓库的协议文档（2026-12-31 查阅，插件稳定版 2.4.10）：
https://github.com/Tencent/openclaw-weixin/blob/main/docs/protocol_zh_CN.md
文档写明它按客户端代码整理，不是完整的服务端契约。

每个微信号扫自己的码，得到自己的机器人；只有单聊。绑定后一两秒内开始收他的消息，不用重启。
聊天记录：协议里的消息只有文字、图片、语音、文件、视频和引用，没有写合并转发；所以只收粘贴的文字和 .txt 文件。
逐条转发过来的文字没有「转发」的标记，和本人打的字分不出来。
没有做：「绑定他人」的实名授权流程（目前默认不要求）、图片和视频、引用的内容、输入状态。
"""

import asyncio
import base64
import logging
import secrets
from pathlib import Path
from urllib.parse import quote
from uuid import uuid4

import httpx

from ..base import FILE_BYTES, Answer, Backoff, Channel, Expired, Message, Scan, Stop, decode, fetch, read_secrets, write_secrets
from ..store import Store

log = logging.getLogger("channels.weixin")

API = "https://ilinkai.weixin.qq.com"
PLUGIN = (2, 4, 10)  # 协议按哪一版插件写的；后台按前三段识别，自己的版本放在后缀
VERSION = ".".join(map(str, PLUGIN)) + "/lifelist-0.1"
BASE_INFO = {"channel_version": VERSION, "bot_agent": "LifeList/0.1"}
APP = {
    "iLink-App-Id": "bot",
    "iLink-App-ClientVersion": str(PLUGIN[0] << 16 | PLUGIN[1] << 8 | PLUGIN[2]),
}
POLL = 35  # 长轮询最多等多久
EXPIRED = -14
USER, BOT, FINISHED = 1, 2, 2
TEXT, IMAGE, VOICE, FILE, VIDEO = 1, 2, 3, 4, 5
TOOLS = (11, 12)  # 工具调用的进度，不是人发的
CDN = "https://novac2c.cdn.weixin.qq.com/c2c"


class Failed(Exception):
    pass


def _headers(token: str | None = None) -> dict:
    uin = base64.b64encode(str(secrets.randbits(32)).encode()).decode()
    known = {"Authorization": f"Bearer {token}"} if token else {}
    return {"AuthorizationType": "ilink_bot_token", "X-WECHAT-UIN": uin, **APP, **known}


def _text(items: list[dict]) -> str:
    """文字，或微信自己转写好的语音。"""
    said = [(i.get("text_item") or {}).get("text") if i.get("type") == TEXT else (i.get("voice_item") or {}).get("text")
            for i in items if i.get("type") in (TEXT, VOICE)]
    return "\n".join(text for text in said if text)


def _open(body: bytes, key: str) -> bytes:
    """微信的文件用 AES-128-ECB 加密；密钥是 16 字节，或者 32 位十六进制，再编成 base64。"""
    from cryptography.hazmat.primitives import padding
    from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

    raw = base64.b64decode(key)
    work = Cipher(algorithms.AES(raw if len(raw) == 16 else bytes.fromhex(raw.decode("ascii"))), modes.ECB()).decryptor()
    plain, unpad = work.update(body) + work.finalize(), padding.PKCS7(128).unpadder()
    return unpad.update(plain) + unpad.finalize()


class Platform(Channel):
    name = "weixin"
    label = "微信"
    scannable = True

    def __init__(self, data: Path, api: str = API, transport: httpx.AsyncBaseTransport | None = None, pause: float = 2):
        super().__init__(data)
        self.api, self.transport, self.pause = api, transport, pause
        self.path = data / "weixin.json"

    def _http(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(timeout=httpx.Timeout(15, read=POLL + 10), transport=self.transport)

    # ---- 收发 ----

    def _accounts(self) -> dict[str, dict]:
        if not self.path.exists():
            if self.forever:
                return {}
            raise Stop("还没有绑定微信号，请先运行：python3 -m channels weixin --login")
        return {a["ilink_user_id"]: a for a in read_secrets(self.path, {"accounts": "…"})["accounts"]}

    async def run(self, answer: Answer) -> None:
        self.cursors = Store(self.data / "channels.db")
        try:
            async with self._http() as self.http:
                await self._serve(self._accounts, lambda account: self._listen(account, answer))
        finally:
            self.cursors.close()
        raise Stop("绑定都过期了，请重新运行：python3 -m channels weixin --login")

    async def _call(self, account: dict, name: str, body: dict) -> dict:
        r = await self.http.post(
            f"{account['baseurl'].rstrip('/')}/ilink/bot/{name}",
            json={**body, "base_info": BASE_INFO},
            headers=_headers(account["bot_token"]),
        )
        r.raise_for_status()
        return r.json()

    async def _listen(self, account: dict, answer: Answer) -> None:
        mark, backoff = f"weixin:{account['ilink_bot_id']}", Backoff(self.pause, 30)
        await self._tell(account, "msg/notifystart")
        log.info("一个微信号已开始收消息")
        try:
            while True:
                try:
                    found = await self._call(account, "getupdates", {"get_updates_buf": self.cursors.mark(mark)})
                    code = found.get("errcode") or found.get("ret") or 0
                    if EXPIRED in (found.get("errcode"), found.get("ret")):
                        log.warning("一个微信号的绑定过期了，需要重新扫码")
                        return
                    if code:
                        raise Failed(f"错误码 {code}")
                except httpx.ReadTimeout:
                    continue  # 长轮询等满了，没有新消息
                except (httpx.HTTPError, ValueError, Failed) as error:
                    log.warning("收消息失败：%s", error if isinstance(error, Failed) else type(error).__name__)
                    await backoff.wait()
                    continue
                backoff.reset()
                for message in found.get("msgs") or []:
                    await self._handle(account, message, answer)
                if cursor := found.get("get_updates_buf"):
                    self.cursors.set_mark(mark, cursor)
        finally:
            await self._tell(account, "msg/notifystop")

    async def _tell(self, account: dict, name: str) -> None:
        """告诉后台上线或下线；官方插件失败时也只记一条警告。"""
        try:
            await self._call(account, name, {})
        except (httpx.HTTPError, ValueError):
            log.warning("上下线通知没有发出去")

    async def _handle(self, account: dict, message: dict, answer: Answer) -> None:
        sender = message.get("from_user_id")
        # 和官方插件一样，只听绑定者本人；群消息没有可靠的 @ 标识，一律不理
        if message.get("message_type") != USER or message.get("group_id") or sender != account["ilink_user_id"]:
            return
        try:
            items = message.get("item_list") or []
            text, about = _text(items), {}
            if not text.strip():
                about = await self._attached(items)
                if not about:
                    return
            message_id = message.get("message_id") or message.get("client_id") or uuid4().hex
            reply = await answer(Message(str(message_id), sender, text, **about))
            if reply:
                await self._reply(account, sender, reply, message.get("context_token"))
        except Failed as error:
            log.warning("回复没有发出去：%s", error)
        except Exception as error:  # 一条消息出错不影响后面的；只记类型，免得带出内容
            log.error("处理消息时出错：%s", type(error).__name__)

    async def _attached(self, items: list[dict]) -> dict:
        """没有文字的消息：.txt 当作聊天记录读进内存，别的只说读不了。"""
        kinds = {item.get("type") for item in items} - set(TOOLS)
        if FILE not in kinds:
            if not kinds or VOICE in kinds:
                return {}
            return {"odd": "file" if kinds <= {IMAGE, VIDEO} else "hidden"}
        file = next((i.get("file_item") or {}) for i in items if i.get("type") == FILE)
        media = file.get("media") or {}
        if not str(file.get("file_name", "")).lower().endswith(".txt"):
            return {"odd": "file"}
        try:
            url = media.get("full_url") or f"{CDN}/download?encrypted_query_param={quote(media['encrypt_query_param'], safe='')}"
            body = await fetch(self.http, url, FILE_BYTES + 16)
            return {"record": decode(await asyncio.to_thread(_open, body, media["aes_key"])) or " "}
        except OverflowError:
            return {"odd": "long"}
        except UnicodeError:
            return {"odd": "file"}
        except (httpx.HTTPError, KeyError, ValueError, ImportError) as error:
            log.warning("文件没有取下来：%s", type(error).__name__)
            return {"odd": "lost"}

    async def _reply(self, account: dict, person: str, text: str, context: str | None) -> None:
        sent = await self._call(account, "sendmessage", {"msg": {
            "from_user_id": "",
            "to_user_id": person,
            "client_id": f"lifelist-{uuid4().hex}",
            "message_type": BOT,
            "message_state": FINISHED,
            "context_token": context,
            "item_list": [{"type": TEXT, "text_item": {"text": text}}],
        }})
        if sent.get("ret"):
            raise Failed(f"错误码 {sent['ret']}")
        if not sent.get("message_id"):
            # 官方仓库的 issue 399、461：只回 {"ret":0} 时，手机上往往收不到
            log.warning("微信没有给出消息编号，对方可能没收到")

    # ---- 绑定 ----

    def owner_of(self, account: dict) -> str:
        return account["ilink_user_id"]

    def save(self, account: dict) -> None:
        old = read_secrets(self.path, {"accounts": "…"})["accounts"] if self.path.exists() else []
        write_secrets(self.path, {"accounts": [*(a for a in old if a["ilink_user_id"] != account["ilink_user_id"]), account]})

    async def login(self) -> None:
        """在终端里绑定。机器人正在跑也没关系，它会自己发现新绑定的号。"""
        for _ in range(3):
            try:
                self.save(await self.bind(_Terminal()))
            except Expired:
                print("二维码过期了，换一张。")
                continue
            print("绑定好了。机器人没有在运行的话：python3 -m channels weixin")
            return
        raise Stop("没有完成扫码，请稍后重新运行。")

    async def bind(self, scan: Scan) -> dict:
        async with self._http() as http:
            return await self._bind(http, scan)

    async def _bind(self, http: httpx.AsyncClient, scan: Scan) -> dict:
        try:
            # 不报本地已有的绑定：报了的话，绑定过的人再扫就不给凭据，也就没法知道扫码的是谁
            r = await http.post(f"{self.api}/ilink/bot/get_bot_qrcode?bot_type=3", json={"local_token_list": []}, headers=_headers())
            r.raise_for_status()
            code = r.json()
            code, link = code["qrcode"], code["qrcode_img_content"]
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as error:
            log.warning("拿不到微信的二维码：%s", type(error).__name__)
            raise Stop("拿不到微信的二维码，看看网络，再换一张。") from None
        scan.show(link)

        base, pin = self.api, ""
        while True:
            url = f"{base}/ilink/bot/get_qrcode_status?qrcode={quote(code, safe='')}"
            try:
                r = await http.get(url + (f"&verify_code={quote(pin, safe='')}" if pin else ""), headers=APP)
                r.raise_for_status()
                found = r.json()
            except (httpx.HTTPError, ValueError) as error:
                found = {"status": "wait"}
                if not isinstance(error, httpx.ReadTimeout):
                    await asyncio.sleep(self.pause)
            status = found.get("status", "")
            if "need_verifycode" in status:
                pin = await scan.ask()
            elif status == "scaned":
                pin = ""
                scan.scanned()
            elif status == "scaned_but_redirect" and _tencent(found.get("redirect_host")):
                base = f"https://{found['redirect_host']}"
            elif status == "binded_redirect":
                raise Stop("这个微信号已经接过了，直接去微信里发消息。")
            elif status in ("expired", "verify_code_blocked"):
                raise Expired
            elif status == "confirmed":
                account = {k: found.get(k) for k in ("bot_token", "ilink_bot_id", "baseurl", "ilink_user_id")}
                if not all(account.values()) or not account["baseurl"].startswith("https://"):
                    raise Stop("微信返回的绑定信息不完整，没有保存。")
                return account
            await asyncio.sleep(self.pause / 2)


def _tencent(host: str | None) -> bool:
    return bool(host) and "/" not in host and host.endswith(".qq.com")


class _Terminal(Scan):
    def show(self, url: str) -> None:
        super().show(url)
        _show(url)

    def scanned(self) -> None:
        if self.state != "scanned":
            print("已扫码，请在手机上确认。")
        super().scanned()

    async def ask(self) -> str:
        return (await asyncio.to_thread(input, "请输入手机微信上显示的数字：")).strip()


def _show(link: str) -> None:
    """二维码的内容就是这个链接。装了 qrcode 才能直接画在终端里。"""
    try:
        import qrcode
    except ImportError:
        print("请用要绑定的微信扫码。没有装 qrcode，画不出二维码，请在浏览器打开：")
    else:
        code = qrcode.QRCode()
        code.add_data(link)
        code.print_ascii(invert=True)
        print("请用要绑定的微信扫上面的二维码；看不清就在浏览器打开：")
    print(link)
