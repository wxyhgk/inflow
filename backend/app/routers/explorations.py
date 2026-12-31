from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel

from ..catalog import NEEDS
from ..deps import Conn, Me
from ..services import explorations

router = APIRouter(prefix="/explorations", tags=["explorations"])


class StartBody(BaseModel):
    item_id: int


class AnswerBody(BaseModel):
    answer: str
    step: int | None = None


class ConfirmBody(BaseModel):
    need_key: Literal[tuple(NEEDS)]
    statement: str = ""


@router.post("", status_code=201)
def start(body: StartBody, conn: Conn, user_id: Me):
    return explorations.start(conn, user_id, body.item_id)


@router.get("/{exploration_id}")
def get(exploration_id: int, conn: Conn, user_id: Me):
    return explorations.get(conn, user_id, exploration_id)


@router.post("/{exploration_id}/answers")
def answer(exploration_id: int, body: AnswerBody, conn: Conn, user_id: Me):
    return explorations.answer(conn, user_id, exploration_id, body.answer, body.step)


@router.post("/{exploration_id}/confirm")
def confirm(exploration_id: int, body: ConfirmBody, conn: Conn, user_id: Me):
    return explorations.confirm(conn, user_id, exploration_id, body.need_key, body.statement)


@router.post("/{exploration_id}/abandon")
def abandon(exploration_id: int, conn: Conn, user_id: Me):
    return explorations.abandon(conn, user_id, exploration_id)
