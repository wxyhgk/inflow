from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from ..deps import get_me
from ..services import picks

router = APIRouter(tags=["picks"])


class Lines(BaseModel):
    model_config = ConfigDict(extra="forbid")

    lines: Annotated[list[Annotated[str, StringConstraints(max_length=20_000)]], Field(max_length=5000)]


@router.post("/picks", dependencies=[Depends(get_me, scope="function")])
def pick(body: Lines):
    """他自己说的几句话 → 做成的和想做的事，最多三件。只是提议，不会记下。"""
    return {"things": picks.pick(body.lines)}
