"""后台：现场的入口地址和进来的人。只有这台电脑的主人能看。"""

from fastapi import APIRouter, Depends, Request

from ..deps import Conn, owner_only
from ..hosts import lan_url
from ..services import people

router = APIRouter(tags=["door"], dependencies=[Depends(owner_only, scope="function")])


@router.get("/door")
def door(request: Request, conn: Conn):
    """url 为 null：没开局域网，或者没连 Wi-Fi，别人进不来。"""
    return {"url": lan_url(request.url.port), "people": people.guests(conn)}
