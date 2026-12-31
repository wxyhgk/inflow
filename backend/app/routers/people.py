from typing import Annotated

from fastapi import APIRouter, Response
from pydantic import BaseModel, ConfigDict, StringConstraints

from ..deps import COOKIE, Conn, Me
from ..services import connections, insight, media, people

router = APIRouter(tags=["people"])


class JoinIn(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=12)]


class RenameIn(JoinIn):
    """名字的规则和加入时一样。"""

    model_config = ConfigDict(extra="forbid")


class HelloIn(BaseModel):
    message: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""


@router.get("/join")
def before_joining():
    """加入前要让人看到的一句话。"""
    ai = "你写下的事会发给 Anthropic 的 AI 来挑图。" if insight.key() else ""
    return {"notice": f"内容存在现场这台电脑上。同一个 Wi-Fi 的人能看到你的名字和做成了几件事，看不到你写了什么；你答应和谁在一起或成为一家人后，对方才能看到清单，不想给看的可以藏起来。{ai}随时可以离开并删掉全部内容。"}


@router.post("/join", status_code=201)
def join(body: JoinIn, response: Response, conn: Conn):
    user, token = people.join(conn, body.name)
    response.set_cookie(COOKIE, token, max_age=7 * 86400, httponly=True, samesite="lax")
    return {"user": user, "token": token}


@router.patch("/me")
def rename(body: RenameIn, conn: Conn, user_id: Me):
    return people.rename(conn, user_id, body.name)


@router.delete("/me", status_code=204)
def leave(response: Response, conn: Conn, user_id: Me):
    people.leave(conn, user_id)
    conn.commit()
    media.sweep(conn)
    response.delete_cookie(COOKIE)


@router.get("/nearby")
def nearby(conn: Conn, user_id: Me):
    return people.nearby(conn, user_id)


@router.post("/nearby/{person_id}/hello", status_code=201)
def hello(person_id: int, body: HelloIn, conn: Conn, user_id: Me):
    return connections.hello(conn, user_id, person_id, body.message)
