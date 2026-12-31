"""交换名片。规则见 services/cards.py。"""

from typing import Annotated

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, StringConstraints

from ..deps import Conn, Me
from ..services import cards

router = APIRouter(prefix="/cards", tags=["cards"])
Text = Annotated[str, StringConstraints(strip_whitespace=True, max_length=cards.MOST)]


class CardIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: Text


class OfferIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: Text | None = None


@router.get("")
def every(conn: Conn, user_id: Me):
    return cards.every(conn, user_id)


@router.put("/mine")
def write(body: CardIn, conn: Conn, user_id: Me):
    return cards.write(conn, user_id, body.text)


@router.post("/{person_id}")
def offer(person_id: int, body: OfferIn, conn: Conn, user_id: Me):
    return cards.offer(conn, user_id, person_id, body.text)


@router.post("/{person_id}/refuse", status_code=204)
def refuse(person_id: int, conn: Conn, user_id: Me):
    cards.refuse(conn, user_id, person_id)


@router.post("/{person_id}/told", status_code=204)
def told(person_id: int, conn: Conn, user_id: Me):
    cards.told(conn, user_id, person_id)


@router.delete("/{person_id}", status_code=204)
def take_back(person_id: int, conn: Conn, user_id: Me):
    cards.take_back(conn, user_id, person_id)
