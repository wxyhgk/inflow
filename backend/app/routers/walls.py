import asyncio
import json
from collections.abc import AsyncIterator
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from .. import db
from ..deps import Conn, get_me
from ..errors import api_error
from ..services import people, shows, walls

router = APIRouter(tags=["walls"])
POLL, HEARTBEAT = 0.04, 5


def _who(request: Request, conn: Conn) -> int:
    """平时就是本人；从演示链接进来的，是凭据里的那个编出来的人，只能动那一面墙。"""
    key = request.path_params.get("pass_key")
    if key is None:
        return get_me(request, conn)
    found = shows.person(key, request.path_params.get("code"))
    if found is None:
        raise api_error(404, "show_over", "这一场已经散了，请重新打开。")
    return found


Me = Annotated[int, Depends(_who, scope="function")]
Code = Annotated[str, Path(pattern=r"^\d{4}$")]
Pixels = Annotated[int, Field(ge=100, le=10000)]
Mm = Annotated[float, Field(ge=0.03, le=1.5)]
Lift = Annotated[float, Field(ge=-200, le=400)]


class ScreenIn(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=12)]
    width: Pixels
    height: Pixels
    mm: Mm
    lift: Lift = 0


Show = Literal["walk", "heart", "train", "table", "ring", "five", "rogue"]


class CreateIn(ScreenIn):
    show: Show | None = None


class JoinIn(ScreenIn):
    was: Annotated[str, Field(max_length=32)] | None = None


class ShowIn(BaseModel):
    show: Show


class BringIn(BaseModel):
    item_id: Annotated[int, Field(gt=0)] | None = None


class SpinIn(BaseModel):
    by: Annotated[int, Field(ge=-8, le=8)]


class StoneIn(BaseModel):
    c: Annotated[int, Field(ge=0, le=400)]
    r: Annotated[int, Field(ge=0, le=400)]
    n: Annotated[int, Field(ge=0, le=1000)]  # 第几手：两个人同时点时只算先到的


Cell = tuple[Annotated[int, Field(ge=0, le=400)], Annotated[int, Field(ge=0, le=400)]]


class CellsIn(BaseModel):
    id: Annotated[str, Field(max_length=32)]
    cells: Annotated[list[Cell], Field(max_length=700)]


class FloorIn(BaseModel):
    screens: Annotated[list[CellsIn], Field(min_length=1, max_length=8)]


class StepIn(BaseModel):
    right: Annotated[int, Field(ge=-400, le=400)]
    up: Annotated[int, Field(ge=-400, le=400)]


class PickIn(BaseModel):
    perk: Annotated[str, Field(max_length=12)]


class AdjustIn(BaseModel):
    width: Pixels | None = None
    height: Pixels | None = None
    mm: Mm | None = None
    lift: Lift | None = None


class MoveIn(BaseModel):
    step: Annotated[int, Field(ge=-1, le=1)]


class BesideIn(BaseModel):
    to: Annotated[str, Field(max_length=32)]
    side: Literal["left", "right", "up", "down"]


class SensedIn(BaseModel):
    to: Annotated[str, Field(max_length=32)]
    dx: Annotated[float, Field(ge=-20000, le=20000, allow_inf_nan=False)]
    dy: Annotated[float, Field(ge=-2000, le=2000, allow_inf_nan=False)] | None = None


class SignalIn(BaseModel):
    data: Annotated[str, Field(min_length=1, max_length=4000)]


class ArrangeIn(BaseModel):
    on: bool


class RippleIn(BaseModel):
    x: Annotated[float, Field(ge=0, le=20000)]


@router.get("/walls/clock")
def clock():
    return {"now": walls.now()}


@router.get("/walls/nearby")
def nearby(conn: Conn, user_id: Me):
    return {"walls": walls.nearby(conn, user_id)}


@router.post("/walls", status_code=201)
def create(body: CreateIn, conn: Conn, user_id: Me):
    return walls.create(conn, user_id, body.model_dump(exclude={"show"}), body.show)


@router.post("/walls/{code}/devices", status_code=201)
def join(code: Code, body: JoinIn, conn: Conn, user_id: Me):
    return walls.join(conn, user_id, code, body.model_dump(exclude={"was"}), body.was)


@router.patch("/walls/{code}/devices/{device_id}")
def adjust(code: Code, device_id: str, body: AdjustIn, user_id: Me):
    return walls.adjust(user_id, code, device_id, body.model_dump(exclude_none=True))


@router.post("/walls/{code}/devices/{device_id}/move")
def move(code: Code, device_id: str, body: MoveIn, user_id: Me):
    return walls.move(user_id, code, device_id, body.step)


@router.post("/walls/{code}/devices/{device_id}/beside")
def beside(code: Code, device_id: str, body: BesideIn, user_id: Me):
    return walls.beside(user_id, code, device_id, body.to, body.side)


@router.post("/walls/{code}/devices/{device_id}/sensed")
def sensed(code: Code, device_id: str, body: SensedIn, user_id: Me):
    return walls.sensed(user_id, code, device_id, body.to, body.dx, body.dy)


@router.post("/walls/{code}/devices/{device_id}/signal", status_code=204)
def signal(code: Code, device_id: str, body: SignalIn, user_id: Me):
    walls.signal(user_id, code, device_id, body.data)


@router.get("/walls/{code}/devices/{device_id}/mine")
def mine(code: Code, device_id: str, conn: Conn, user_id: Me):
    return {"things": walls.mine(conn, user_id, code, device_id)}


@router.post("/walls/{code}/devices/{device_id}/bring")
def bring(code: Code, device_id: str, body: BringIn, conn: Conn, user_id: Me):
    return walls.bring(conn, user_id, code, device_id, body.item_id)


@router.delete("/walls/{code}/devices/{device_id}/bring")
def take_back(code: Code, device_id: str, user_id: Me):
    return walls.take_back(user_id, code, device_id)


@router.post("/walls/{code}/show")
def choose(code: Code, body: ShowIn, user_id: Me):
    return walls.choose(user_id, code, body.show)


@router.post("/walls/{code}/spin", status_code=204)
def spin(code: Code, body: SpinIn, user_id: Me):
    walls.spin(user_id, code, body.by)


@router.post("/walls/{code}/stones")
def stone(code: Code, body: StoneIn, user_id: Me):
    return walls.stone(user_id, code, body.c, body.r, body.n)


@router.delete("/walls/{code}/stones/last")
def take_stone(code: Code, user_id: Me):
    return walls.take_stone(user_id, code)


@router.post("/walls/{code}/floor")
def lay(code: Code, body: FloorIn, user_id: Me):
    return walls.lay(user_id, code, [s.model_dump() for s in body.screens])


@router.post("/walls/{code}/devices/{device_id}/step", status_code=204)
def step(code: Code, device_id: str, body: StepIn, user_id: Me):
    walls.step(user_id, code, device_id, body.right, body.up)


@router.post("/walls/{code}/devices/{device_id}/pick")
def pick(code: Code, device_id: str, body: PickIn, user_id: Me):
    return walls.pick(user_id, code, device_id, body.perk)


@router.delete("/walls/{code}/devices/{device_id}", status_code=204)
def leave(code: Code, device_id: str, user_id: Me):
    walls.leave(user_id, code, device_id)


@router.post("/walls/{code}/arranging")
def arrange(code: Code, body: ArrangeIn, user_id: Me):
    return walls.arrange(user_id, code, body.on)


@router.post("/walls/{code}/ripple", status_code=204)
def ripple(code: Code, body: RippleIn, user_id: Me):
    walls.ripple(user_id, code, body.x)


async def _stream(request: Request, me: int, code: str, device_id: str) -> AsyncIterator[str]:
    seen, quiet = -1, 0.0
    said, _ = walls.heard(code, device_id, None)
    try:
        yield "retry: 500\n\n"
        while not await request.is_disconnected():
            found = walls.peek(code, seen)
            if found is None:
                return
            seen, wall = found
            if wall:
                quiet = 0.0
                yield f"event: wall\ndata: {json.dumps(wall, ensure_ascii=False)}\n\n"
            elif quiet >= HEARTBEAT:
                quiet = 0.0
                people.here(me)
                yield ": 还在\n\n"
            said, signals = walls.heard(code, device_id, said)
            for one in signals:
                yield f"event: signal\ndata: {json.dumps(one, ensure_ascii=False)}\n\n"
            await asyncio.sleep(POLL)
            quiet += POLL
    finally:
        try:
            walls.connected(me, code, device_id, False)
        except HTTPException:
            pass  # 已经离开或散了


@router.get("/walls/{code}/devices/{device_id}/events")
async def events(code: Code, device_id: str, request: Request):
    conn = db.connect()
    try:
        me = _who(request, conn)
    finally:
        conn.close()
    walls.connected(me, code, device_id, True)
    return StreamingResponse(
        _stream(request, me, code, device_id), media_type="text/event-stream", headers={"Cache-Control": "no-cache"}
    )
