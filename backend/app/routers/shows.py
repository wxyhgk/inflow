"""现成的演示：打开链接就能演，不用加入。"""

from typing import Annotated, Literal

from fastapi import APIRouter, Request
from pydantic import Field

from ..deps import Conn, who
from ..services import shows
from . import walls

router = APIRouter(tags=["shows"])
# 领到的人用同一套拼屏接口，凭据写在地址里：推送带不了请求头，放进 cookie 又会盖掉原来的身份
router.include_router(walls.router, prefix="/shows/pass/{pass_key}")


class EnterIn(walls.ScreenIn):
    key: Annotated[str, Field(max_length=64)] | None = None
    was: Annotated[str, Field(max_length=32)] | None = None


@router.post("/shows/{kind}/enter", status_code=201)
def enter(kind: Literal["couple", "family", "friends", "five", "rogue"], body: EnterIn, conn: Conn, request: Request):
    return shows.enter(conn, kind, body.model_dump(exclude={"key", "was"}), body.key, body.was, who(request, conn))
