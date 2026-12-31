"""扫码接上微信或 QQ 机器人。加入过的人才能要二维码，发来的事记进他自己的清单。"""

from typing import Annotated, Literal

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, ConfigDict, StringConstraints

from ..deps import COOKIE, HEADER, Conn, Me, owner_only, who
from ..services import bots

Platform = Literal["weixin", "qq"]
router = APIRouter(prefix="/bots", tags=["bots"])


def prepare() -> None:
    bots.start()


class ScanIn(BaseModel):
    """要求 application/json，别的网站就没法替你点。guest：给现场的人扫，只有这台电脑的主人能用。"""

    model_config = ConfigDict(extra="forbid")

    platform: Platform
    guest: bool = False


class DigitsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    platform: Platform
    digits: Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[0-9A-Za-z]{1,12}$")]
    guest: bool = False


@router.get("")
def ready(request: Request, conn: Conn):
    """没打开机器人，或者还没加入，platforms 是空的。"""
    on = bots.running() and who(request, conn) is not None
    return {"platforms": [{"id": k, "label": v} for k, v in bots.LABELS.items()] if on else []}


@router.post("/scan")
def scan(body: ScanIn, request: Request, response: Response, conn: Conn, user_id: Me):
    if body.guest:
        owner_only(request, conn)
    response.headers["Cache-Control"] = "no-store"
    token = request.headers.get(HEADER) or request.cookies.get(COOKIE)
    return bots.scan(user_id, body.platform, token, body.guest)


@router.get("/scan")
def look(response: Response, user_id: Me, platform: Platform, guest: bool = False):
    response.headers["Cache-Control"] = "no-store"
    return bots.look(user_id, platform, guest)


@router.post("/scan/digits")
def digits(body: DigitsIn, user_id: Me):
    return bots.digits(user_id, body.platform, body.digits, body.guest)
