"""实时语音。这台电脑的主人和现场加入的人都能用，说到的事记进各自的清单。"""

from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from ..deps import Conn, Me, get_me, who
from ..services import live, needs

router = APIRouter(prefix="/live", tags=["live"])


class Offer(BaseModel):
    """浏览器的 SDP。要求 application/json，别的网站就没法替你点开始。"""

    model_config = ConfigDict(extra="forbid")

    sdp: Annotated[str, StringConstraints(min_length=1, max_length=64_000)]


class Line(BaseModel):
    model_config = ConfigDict(extra="forbid")

    me: bool
    text: Annotated[str, StringConstraints(max_length=2000)]


class Talked(BaseModel):
    """这一通里说过的话和已经记下的事。只用来挑这一次，不保存，不写日志。"""

    model_config = ConfigDict(extra="forbid")

    said: Annotated[list[Line], Field(max_length=60)]
    noted: Annotated[list[Annotated[str, StringConstraints(max_length=200)]], Field(max_length=60)] = []


class Heard(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, max_length=4000)]


@router.get("")
def ready(request: Request, conn: Conn):
    """没有密钥、或还没加入，都是 false：网页不显示入口，也不报错。"""
    return {"ready": who(request, conn) is not None and live.key() is not None}


@router.post("/call")
def call(body: Offer, response: Response, user_id: Me):
    """support 是求助信息的原文，先交给网页备着，要用时不必再等。"""
    response.headers["Cache-Control"] = "no-store"
    return {**live.open_door(user_id, body.sdp), "support": needs.SUPPORT_NOTICE}


@router.post("/pick", dependencies=[Depends(get_me, scope="function")])
def pick(body: Talked):
    """GPT-Live 觉得有事要记时来问：先查求助，再由 Haiku 挑。"""
    if needs.needs_support("".join(one.text for one in body.said if one.me)):
        return {"support": needs.SUPPORT_NOTICE, "items": []}
    found = live.pick([one.model_dump() for one in body.said], body.noted)
    return {"support": needs.SUPPORT_NOTICE if found["danger"] else None, "items": [] if found["danger"] else found["items"]}


@router.post("/heard", dependencies=[Depends(get_me, scope="function")])
def heard(body: Heard):
    """刚听到的话要不要停下来给求助信息。不保存，不写日志。"""
    return {"support": needs.SUPPORT_NOTICE if needs.needs_support(body.text) else None}
