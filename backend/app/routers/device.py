from typing import Annotated, Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel, StringConstraints, model_validator

from ..deps import Conn, Me
from ..services import device

router = APIRouter(tags=["device"])


class DeviceEvent(BaseModel):
    kind: Literal["tap", "double_tap", "swipe_left", "swipe_right", "raise", "lower", "mute", "voice", "moment"]
    text: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] | None = None

    @model_validator(mode="after")
    def speech_needs_text(self):
        if self.kind in ("voice", "moment") and not self.text:
            raise ValueError("语音事件需要带上说的话。")
        return self


class Saying(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]


@router.post("/say")
def say(body: Saying, conn: Conn, user_id: Me):
    return device.say(conn, user_id, body.text)


@router.get("/device")
def state(conn: Conn, user_id: Me):
    return device.get_state(conn, user_id)


@router.post("/device/events")
def handle(body: DeviceEvent, conn: Conn, user_id: Me):
    return device.handle(conn, user_id, body.kind, body.text)


@router.get("/device/events")
def events(conn: Conn, user_id: Me, limit: Annotated[int, Query(ge=1, le=100)] = 20):
    return {"events": device.list_events(conn, user_id, limit)}
