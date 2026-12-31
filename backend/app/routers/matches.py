from typing import Annotated

from fastapi import APIRouter
from pydantic import BaseModel, StringConstraints

from ..deps import Conn, Me
from ..services import matching

router = APIRouter(tags=["matches"])


class ProfileIn(BaseModel):
    exploration_id: int
    share_note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""
    active: bool


@router.get("/matches/profiles")
def profiles(conn: Conn, user_id: Me):
    return {"profiles": matching.get_profiles(conn, user_id)}


@router.put("/matches/profile")
def save_profile(body: ProfileIn, conn: Conn, user_id: Me):
    return matching.save_profile(conn, user_id, body.exploration_id, body.share_note, body.active)


@router.get("/matches")
def matches(exploration_id: int, conn: Conn, user_id: Me):
    return matching.find_matches(conn, user_id, exploration_id)
