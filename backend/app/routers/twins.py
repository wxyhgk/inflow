from typing import Annotated, Literal

from fastapi import APIRouter, Request
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
from pydantic import BaseModel, Field, StringConstraints

from ..catalog import NEEDS
from ..deps import Conn, Me
from ..services import twins


class NoEchoRoute(APIRoute):
    """FastAPI 的 422 默认会带回原始输入；这里去掉，语气样本不能出现在响应里。"""

    def get_route_handler(self):
        handle = super().get_route_handler()

        async def without_input(request: Request):
            try:
                return await handle(request)
            except RequestValidationError as e:
                raise RequestValidationError(
                    [{k: err[k] for k in ("type", "loc", "msg")} for err in e.errors()]
                ) from None

        return without_input


router = APIRouter(tags=["twins"], route_class=NoEchoRoute)

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]


class ConsentIn(BaseModel):
    acknowledged: Literal[True]
    audience: Literal["self", "connections"]
    allowed_topics: Annotated[list[Literal[tuple(NEEDS)]], Field(min_length=1)]
    samples: Annotated[list[Text], Field(min_length=1, max_length=5)]


class MessageIn(BaseModel):
    body: Text


@router.get("/twins")
def list_twins(conn: Conn, user_id: Me):
    return {"twins": twins.list_twins(conn, user_id)}


@router.get("/twins/me/consent")
def get_consent(conn: Conn, user_id: Me):
    return twins.get_consent(conn, user_id)


@router.put("/twins/me/consent")
def grant(body: ConsentIn, conn: Conn, user_id: Me):
    return twins.grant(conn, user_id, body.audience, body.allowed_topics, body.samples)


@router.delete("/twins/me/consent")
def revoke(conn: Conn, user_id: Me):
    return twins.revoke(conn, user_id)


@router.get("/twins/{owner_id}/messages")
def list_messages(owner_id: int, conn: Conn, user_id: Me):
    return {"messages": twins.list_messages(conn, user_id, owner_id)}


@router.post("/twins/{owner_id}/messages", status_code=201)
def send_message(owner_id: int, body: MessageIn, conn: Conn, user_id: Me):
    return twins.send_message(conn, user_id, owner_id, body.body)


@router.delete("/twins/{owner_id}/messages", status_code=204)
def clear_messages(owner_id: int, conn: Conn, user_id: Me):
    twins.clear_messages(conn, user_id, owner_id)
