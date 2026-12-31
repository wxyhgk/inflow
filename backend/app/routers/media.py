import os
import tempfile
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Query, Request
from fastapi.responses import FileResponse

from .. import db
from ..deps import Conn, Me
from ..errors import api_error
from ..services import items, media

router = APIRouter(tags=["media"])


@router.post("/items/{item_id}/media", status_code=201)
async def upload(
    item_id: int,
    request: Request,
    conn: Conn,
    user_id: Me,
    caption: Annotated[str, Query(max_length=200)] = "",
    credit: Annotated[str, Query(max_length=200)] = "",
    source_url: Annotated[str, Query(max_length=500)] = "",
):
    """请求体就是文件本身，边收边写，不占内存。"""
    items.get_item(conn, user_id, item_id)
    # 要求 image/* 或 video/*：别的网站想偷偷往本机传文件时，浏览器会先拦下。
    if not request.headers.get("content-type", "").startswith(("image/", "video/")):
        raise api_error(415, "unsupported_media", media.TYPES)
    handle, name = tempfile.mkstemp(prefix="upload-", dir=media.folder())
    part = Path(name)
    try:
        size = 0
        with os.fdopen(handle, "wb") as out:
            async for chunk in request.stream():
                size += len(chunk)
                if size > media.MAX_BYTES:
                    raise api_error(413, "too_large", "文件太大，最多 200 MB。")
                out.write(chunk)
        return media.add(conn, item_id, part, caption, credit, source_url)
    finally:
        part.unlink(missing_ok=True)


@router.get("/media/{media_id}")
def read(media_id: int, conn: Conn, user_id: Me):
    path, mime = media.find(conn, user_id, media_id)
    return FileResponse(path, media_type=mime, headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private"})


@router.delete("/media/{media_id}", status_code=204)
def delete(media_id: int, conn: Conn, user_id: Me):
    media.delete(conn, user_id, media_id)
    conn.commit()
    media.sweep(conn)
