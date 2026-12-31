from typing import Annotated

from fastapi import APIRouter
from pydantic import BaseModel, StringConstraints

from ..deps import Conn, Me
from ..services import deep_links

router = APIRouter(tags=["deep-links"])

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]


class ResponseIn(BaseModel):
    accept: bool


class AnswerIn(BaseModel):
    answer: Text


class FirstStepIn(BaseModel):
    text: Text


@router.get("/connections/{connection_id}/deep-link")
def current(connection_id: int, conn: Conn, user_id: Me):
    return {"deep_link": deep_links.current(conn, user_id, connection_id)}


@router.post("/connections/{connection_id}/deep-link", status_code=201)
def invite(connection_id: int, conn: Conn, user_id: Me):
    return deep_links.invite(conn, user_id, connection_id)


@router.post("/deep-links/{deep_link_id}/simulate-response")
def simulate_response(deep_link_id: int, body: ResponseIn, conn: Conn, user_id: Me):
    return deep_links.simulate_response(conn, user_id, deep_link_id, body.accept)


@router.post("/deep-links/{deep_link_id}/respond")
def respond(deep_link_id: int, body: ResponseIn, conn: Conn, user_id: Me):
    return deep_links.respond(conn, user_id, deep_link_id, body.accept)


@router.post("/deep-links/{deep_link_id}/answers")
def answer(deep_link_id: int, body: AnswerIn, conn: Conn, user_id: Me):
    return deep_links.answer(conn, user_id, deep_link_id, body.answer)


@router.put("/deep-links/{deep_link_id}/first-step")
def set_first_step(deep_link_id: int, body: FirstStepIn, conn: Conn, user_id: Me):
    return deep_links.set_first_step(conn, user_id, deep_link_id, body.text)


@router.post("/deep-links/{deep_link_id}/end")
def end(deep_link_id: int, conn: Conn, user_id: Me):
    return deep_links.end(conn, user_id, deep_link_id)
