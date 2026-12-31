"""后台：规定谁和谁是什么关系。只有这台电脑的主人能用。"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ..deps import Conn, Me, owner_only
from ..services import people, ties, users

router = APIRouter(prefix="/ties", tags=["ties"], dependencies=[Depends(owner_only, scope="function")])


class TieIn(BaseModel):
    kind: Literal["couple", "family", "friends"]
    people: Annotated[list[int], Field(max_length=12)]


@router.get("")
def everyone(conn: Conn, user_id: Me):
    return {"people": [users.public(conn, user_id), *(g["user"] for g in people.guests(conn))], "ties": ties.every(conn)}


@router.post("", status_code=201)
def set_kind(body: TieIn, conn: Conn):
    return ties.set_kind(conn, body.kind, body.people)


@router.delete("/{tie_id}", status_code=204)
def drop(tie_id: int):
    ties.drop(tie_id)
