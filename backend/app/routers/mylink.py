"""我的链接：取自己的、在另一台设备上打开、在这台电脑上换回主人。"""

import logging
import re
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, ConfigDict, StringConstraints

from ..deps import COOKIE, HEADER, Conn, Me, on_this_computer, owner, who
from ..errors import api_error
from ..hosts import lan_url
from ..services import mylink, users

router = APIRouter(prefix="/mylink", tags=["mylink"])


class _NoIds(logging.Filter):
    """访问日志会连着网址后面的 ?id= 一起记下来，那就等于记下了谁都能用的钥匙。"""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.args, tuple):
            record.args = tuple(re.sub(r"\?\S*", "?…", a) if isinstance(a, str) and re.search(r"[?&]id=", a, re.I) else a for a in record.args)
        return True


_no_ids = _NoIds()


def prepare() -> None:
    logging.getLogger("uvicorn.access").addFilter(_no_ids)  # 加同一个两次也只算一个


class OpenIn(BaseModel):
    """switch：这里已经是另一个人，本人点头要换。"""

    model_config = ConfigDict(extra="forbid")

    id: Annotated[str, StringConstraints(max_length=200)]
    switch: bool = False


def _at_home(request: Request) -> bool:
    """坐在这台电脑前，而且没有换成别人。"""
    return on_this_computer(request) and not (request.headers.get(HEADER) or request.cookies.get(COOKIE))


@router.get("")
def mine(request: Request, response: Response, conn: Conn, user_id: Me):
    """url 为 null：没开局域网，或者没连 Wi-Fi。borrowed：这台电脑现在不是主人在用，可以换回来。"""
    if user_id == owner(conn) and not _at_home(request):
        raise api_error(403, "owner_only", "主人的链接只有在这台电脑上看得到。")
    response.headers["Cache-Control"] = "no-store"
    found, base = mylink.mine(conn, user_id), lan_url(request.url.port)
    return {
        "id": found, "url": base and f"{base}/?id={quote(found, safe='')}",
        "borrowed": on_this_computer(request) and user_id != owner(conn),
    }


@router.post("")
def open_it(body: OpenIn, request: Request, response: Response, conn: Conn):
    """换成 cookie。打开网址本身什么也不会发生，聊天软件预览链接也没关系。"""
    target = mylink.find(conn, body.id, request.client.host if request.client else "")
    user, now = users.public(conn, target), who(request, conn)
    if now == target:
        return {"user": user}
    if now is not None and not body.switch:
        here = users.public(conn, now)["display_name"]
        back = "" if _at_home(request) else f"以后要用「{here}」的链接才能换回来。"
        raise api_error(409, "someone_else", f"这里现在是「{here}」。换成「{user['display_name']}」？{back}")
    if target == owner(conn) and on_this_computer(request):
        response.delete_cookie(COOKIE)
    else:
        response.set_cookie(COOKIE, mylink.let_in(conn, target), max_age=7 * 86400, httponly=True, samesite="lax")
    return {"user": user}


@router.delete("", status_code=204)
def go_home(request: Request, response: Response):
    """这台电脑换回主人。那个人的内容都还在，用他的链接随时能再打开。"""
    if not on_this_computer(request):
        raise api_error(403, "owner_only", "只有在这台电脑上能这么做。")
    response.delete_cookie(COOKIE)
