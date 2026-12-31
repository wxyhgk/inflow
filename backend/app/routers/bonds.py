from typing import Annotated, Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field, StringConstraints, model_validator

from ..deps import Conn, Me
from ..services import bonds

router = APIRouter(prefix="/bonds", tags=["bonds"])


class StartIn(BaseModel):
    kind: Literal["couple", "family", "friends"]
    name: Annotated[str, StringConstraints(strip_whitespace=True, max_length=12)] = ""
    people: Annotated[list[int], Field(min_length=1, max_length=11)]

    @model_validator(mode="after")
    def _two(self):
        if self.kind == "couple" and len(self.people) != 1:
            raise ValueError("两个人在一起，只能邀请一个人")
        return self


class InviteIn(BaseModel):
    person: int


class AnswerIn(BaseModel):
    accept: bool


class LeaveIn(BaseModel):
    hide_mine: bool = False


class SwitchIn(BaseModel):
    on: bool


@router.get("")
def mine(conn: Conn, user_id: Me):
    return {"bonds": bonds.of(conn, user_id)}


@router.post("", status_code=201)
def start(body: StartIn, conn: Conn, user_id: Me):
    return bonds.start(conn, user_id, body.kind, body.name, body.people)


@router.post("/{bond_id}/invite", status_code=201)
def invite(bond_id: int, body: InviteIn, conn: Conn, user_id: Me):
    return bonds.invite(conn, user_id, bond_id, body.person)


@router.post("/{bond_id}/answer")
def answer(bond_id: int, body: AnswerIn, conn: Conn, user_id: Me):
    return {"bond": bonds.answer(conn, user_id, bond_id, body.accept)}


@router.post("/{bond_id}/leave")
def leave(bond_id: int, body: LeaveIn, conn: Conn, user_id: Me):
    return {"bond": bonds.leave(conn, user_id, bond_id, body.hide_mine)}


@router.post("/{bond_id}/put-away")
def put_away(bond_id: int, body: SwitchIn, conn: Conn, user_id: Me):
    return bonds.put_away(conn, user_id, bond_id, body.on)


@router.post("/{bond_id}/items/{item_id}/hidden")
def hide(bond_id: int, item_id: int, body: SwitchIn, conn: Conn, user_id: Me):
    return bonds.hide(conn, user_id, bond_id, item_id, body.on)
