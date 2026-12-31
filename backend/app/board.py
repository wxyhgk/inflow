"""开发板的入口：一个独立的小服务，只有板子用得到的几个接口。

网页的 /api 没有登录，默认不开给局域网；板子又必须走 Wi-Fi。所以单独开一个端口，
只露出 /board，每个请求都要带配对密钥。业务规则全在 services/device.py，与网页里的模拟设备共用。
协议见 board/PROTOCOL.md。
"""

import asyncio
import hashlib
import json
import os
import secrets
import threading
from collections import OrderedDict
from collections.abc import Callable
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import APIRouter, Depends, FastAPI, Header, Query, Request, Response

from . import clock, config, db
from .deps import Conn, owner
from .errors import api_error
from .routers.device import DeviceEvent
from .services import board_screen, device, items, voice

POLL = 0.25
REFRESH = 5  # 没有写入时也隔一会儿重算一次：时钟会走


def token() -> str:
    """配对密钥：第一次用时生成，放在数据库旁边，只有本人能读。删掉文件就会换新的。"""
    path = config.db_path().parent / "board_token"
    try:
        handle = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        return path.read_text(encoding="ascii").strip()
    made = secrets.token_hex(16)
    with os.fdopen(handle, "w", encoding="ascii") as f:
        f.write(made)
    return made


def paired(authorization: Annotated[str, Header()] = "") -> None:
    if config.lan():
        return  # 整个服务都对局域网开放了，单独锁这几个接口没有意义
    if not secrets.compare_digest(authorization.encode(), f"Bearer {token()}".encode()):
        raise api_error(401, "not_paired", "配对密钥不对。")


def _wearer(conn: Conn) -> int:
    """板子没有加入的步骤，永远算作这台电脑的主人；局域网模式下也一样。"""
    return owner(conn)


Wearer = Annotated[int, Depends(_wearer, scope="function")]


def _grown(conn: Conn, user_id: int, state: dict) -> list[str]:
    """今年做成的事，新的在前；新的一年还没有时先看去年的。只有首页画它，遮挡时连有几件都不给。"""
    if state["shielded"] or state["page"] != "clock":
        return []
    done = items.list_items(conn, user_id, status="done")
    for year in (clock.current_year(), clock.current_year() - 1):
        found = [i for i in done if (i["completed_on"] or "").startswith(str(year))]
        if found:
            return [i["title"] for i in sorted(found, key=lambda i: (i["completed_on"], i["id"]), reverse=True)]
    return []


def _for_board(conn: Conn, user_id: int, state: dict) -> dict:
    """电量由板子自己知道；rev 只随内容变，板子重启或服务重启都不影响。"""
    shown = {k: state[k] for k in ("page", "shielded", "muted", "screen")}
    drawn = [shown, _grown(conn, user_id, state)]  # 画面上的灯多了一盏，也要让板子重画
    digest = hashlib.sha256(json.dumps(drawn, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    return {"rev": digest[:12], **shown}


def _handled(conn: Conn, user_id: int, result: dict) -> dict:
    return {
        **_for_board(conn, user_id, result["state"]),
        "spoken": result["spoken"], "icon": result["icon"], "changed": result["changed"],
    }


_answered: OrderedDict[str, dict] = OrderedDict()
_one_at_a_time = threading.Lock()
RequestId = Annotated[str, Header(alias="X-Request-Id", max_length=64)]


def _once(conn: Conn, user_id: int, request_id: str, act: Callable[[], dict]) -> dict:
    """Wi-Fi 断在回复途中时，板子会带着同一个编号重发：直接给回上次的结果，不重做一遍。"""
    with _one_at_a_time:
        if request_id in _answered:
            return _answered[request_id]
        reply = _handled(conn, user_id, act())
        conn.commit()  # 先落库再记住，否则提交失败后重发会得到假的成功
        if request_id:
            _answered[request_id] = reply
            while len(_answered) > 64:
                _answered.popitem(last=False)
        return reply


router = APIRouter(prefix="/board", dependencies=[Depends(paired)])


@router.get("/state")
async def state(
    request: Request, seen: str = "", wait: Annotated[float, Query(ge=0, le=25)] = 0
) -> dict:
    """长轮询：内容和 seen 不同就立刻返回，否则最多等 wait 秒。"""
    conn = db.connect()
    try:
        me = owner(conn)
        loop = asyncio.get_running_loop()
        until = loop.time() + wait
        version, drawn_at, now = None, 0.0, None
        while True:
            latest = conn.execute("PRAGMA data_version").fetchone()[0]
            if latest != version or loop.time() - drawn_at >= REFRESH:
                version, drawn_at = latest, loop.time()
                now = _for_board(conn, me, device.get_state(conn, me))
            if now["rev"] != seen or loop.time() >= until or await request.is_disconnected():
                return now
            await asyncio.sleep(POLL)
    finally:
        conn.close()


@router.get("/screen")
def screen(conn: Conn, user_id: Wearer, rev: str = "", said: str = "") -> Response:
    """画好的整屏，给没有中文字库的板子：240×320，每像素两个字节的 RGB565，低字节在前。

    画的总是此刻的内容，X-Rev 说明是哪一版；rev 只是板子想要的那一版，不一样也照给最新的。
    said 填某次操作的 X-Request-Id，就画那次的回应。
    """
    now = device.get_state(conn, user_id)
    answered = _answered.get(said) if said else None
    # 抬起时的回应可能带着原话：已经放下了就不再画出来
    words = answered["spoken"] if answered and (answered["shielded"] or not now["shielded"]) else None
    current = _for_board(conn, user_id, now)
    return Response(
        board_screen.draw(current, _grown(conn, user_id, now), words, bool(answered and answered["icon"])),
        media_type="application/octet-stream",
        headers={"X-Rev": current["rev"], "Cache-Control": "no-store"},
    )


@router.post("/events")
def event(body: DeviceEvent, conn: Conn, user_id: Wearer, request_id: RequestId = "") -> dict:
    return _once(conn, user_id, request_id, lambda: device.handle(conn, user_id, body.kind, body.text))


async def _wav(request: Request) -> bytes:
    """不等收完就拦下过长的录音。"""
    body = bytearray()
    async for chunk in request.stream():
        body += chunk
        if len(body) > voice.MAX_BYTES:
            raise api_error(413, "too_long", f"一次最多说 {voice.MAX_SECONDS} 秒。")
    return voice.read_wav(bytes(body))


@router.post("/voice")
def spoken(
    pcm: Annotated[bytes, Depends(_wav)], conn: Conn, user_id: Wearer, request_id: RequestId = "",
    kind: device.Spoken = "moment",
) -> dict:
    """按住说话的录音。kind=moment 记一件做过的事；kind=voice 当作命令或回答。"""
    return _once(conn, user_id, request_id, lambda: device.handle(conn, user_id, kind, voice.transcribe(pcm)))


@asynccontextmanager
async def lifespan(_: FastAPI):
    conn = db.connect()
    try:
        db.init_db(conn)
        conn.commit()
    finally:
        conn.close()
    yield


app = FastAPI(title="LifeList 开发板入口", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.include_router(router)
