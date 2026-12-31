"""聊天机器人听懂一句话。只有加入过的人能用。"""

from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from ..deps import get_me
from ..services import insight, needs, reply

router = APIRouter(prefix="/reply", tags=["reply"])


class Line(BaseModel):
    model_config = ConfigDict(extra="forbid")

    me: bool
    text: Annotated[str, StringConstraints(max_length=1000)]


class Said(BaseModel):
    """最近几句话，最后一句是刚说的。不保存。"""

    model_config = ConfigDict(extra="forbid")

    said: Annotated[list[Line], Field(min_length=1, max_length=20)]


@router.get("")
def ready() -> dict:
    """没有密钥时是 false：机器人退回关键词。"""
    return {"ready": insight.key() is not None}


@router.post("", dependencies=[Depends(get_me, scope="function")])
def answer(body: Said) -> dict:
    """先查求助，再由 Haiku 判断。support 有内容时只回那一段。"""
    nothing = {"support": needs.SUPPORT_NOTICE, "items": [], "name": None, "do": "none", "say": ""}
    if needs.needs_support("\n".join(one.text for one in body.said if one.me)):
        return nothing
    found = reply.think([one.model_dump() for one in body.said])
    return nothing if found.pop("danger") else {"support": None, **found}
