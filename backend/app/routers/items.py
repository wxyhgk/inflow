from typing import Annotated, Literal

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field

from .. import clock
from ..catalog import ACTIVITIES
from ..deps import Conn, Me
from ..services import items, media

router = APIRouter(prefix="/items", tags=["items"])

Status = Literal["open", "done"]
ActivityKey = Literal[tuple(ACTIVITIES)]
RegretLevel = Annotated[int, Field(ge=0, le=3)]
Year = Annotated[int, Field(ge=1900, le=2200)]


class ItemCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str
    note: str = ""
    status: Status = "open"
    regret_level: RegretLevel = 0
    target_year: Year | None = None
    activity_key: ActivityKey | None = None


class ItemUpdate(BaseModel):
    """默认值只表示「没有传」，不会写入；只有 activity_key 可以传 null 来清空。"""

    model_config = ConfigDict(extra="forbid")

    title: str = ""
    note: str = ""
    status: Status = "open"
    regret_level: RegretLevel = 0
    target_year: Year = 0
    activity_key: ActivityKey | None = None


@router.get("")
def list_items(conn: Conn, user_id: Me, status: Status | None = None, year: int | None = None):
    return {
        "items": items.list_items(conn, user_id, status, year),
        "summary": items.summary(conn, user_id),
    }


@router.get("/regrets")
def regrets(conn: Conn, user_id: Me):
    found, year = items.regrets(conn, user_id), clock.current_year()
    return {"year": year, "from_year": found[0]["target_year"] if found else year, "items": found}


@router.post("", status_code=201)
def create(body: ItemCreate, conn: Conn, user_id: Me):
    return items.create_item(conn, user_id, **body.model_dump())


@router.patch("/{item_id}")
def update(item_id: int, body: ItemUpdate, conn: Conn, user_id: Me):
    return items.update_item(conn, user_id, item_id, body.model_dump(exclude_unset=True))


@router.delete("/{item_id}", status_code=204)
def delete(item_id: int, conn: Conn, user_id: Me):
    items.delete_item(conn, user_id, item_id)
    conn.commit()
    media.sweep(conn)
