from typing import Annotated

from fastapi import APIRouter
from pydantic import BaseModel, StringConstraints

from ..deps import Conn, Me
from ..services import connections

router = APIRouter(tags=["connections"])


class ConnectionIn(BaseModel):
    target_user_id: int
    activity_key: str
    need_key: str
    message: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""


class ResponseIn(BaseModel):
    accept: bool


class MessageIn(BaseModel):
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]


@router.get("/connections")
def list_connections(conn: Conn, user_id: Me):
    return {"connections": connections.list_connections(conn, user_id)}


@router.post("/connections", status_code=201)
def request_connection(body: ConnectionIn, conn: Conn, user_id: Me):
    return connections.request(
        conn, user_id, body.target_user_id, body.activity_key, body.need_key, body.message
    )


@router.get("/connections/{connection_id}")
def get_connection(connection_id: int, conn: Conn, user_id: Me):
    return connections.get(conn, user_id, connection_id)


@router.post("/connections/{connection_id}/simulate-response")
def simulate_response(connection_id: int, body: ResponseIn, conn: Conn, user_id: Me):
    return connections.simulate_response(conn, user_id, connection_id, body.accept)


@router.post("/connections/{connection_id}/respond")
def respond(connection_id: int, body: ResponseIn, conn: Conn, user_id: Me):
    return connections.respond(conn, user_id, connection_id, body.accept)


@router.post("/connections/{connection_id}/close")
def close_connection(connection_id: int, conn: Conn, user_id: Me):
    return connections.close(conn, user_id, connection_id)


@router.get("/connections/{connection_id}/messages")
def list_messages(connection_id: int, conn: Conn, user_id: Me):
    return {"messages": connections.list_messages(conn, user_id, connection_id)}


@router.post("/connections/{connection_id}/messages", status_code=201)
def send_message(connection_id: int, body: MessageIn, conn: Conn, user_id: Me):
    return connections.send_message(conn, user_id, connection_id, body.body)
