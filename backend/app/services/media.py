"""每件事的照片和视频：登记在数据库，文件放在 media/ 目录。"""

import sqlite3
from pathlib import Path

from .. import db
from ..errors import api_error, not_found

MAX_BYTES = 200 * 1024 * 1024
KINDS = {
    "image/jpeg": "image", "image/png": "image", "image/webp": "image", "image/gif": "image",
    "video/mp4": "video", "video/quicktime": "video", "video/webm": "video",
}
TYPES = "只支持 JPG、PNG、WebP、GIF 图片，以及 MP4、MOV、WebM 视频。"


def folder() -> Path:
    path = db.db_path().parent / "media"
    path.mkdir(parents=True, exist_ok=True)
    return path


def sniff(head: bytes) -> str | None:
    """按文件开头判断真实类型，不信任对方自称的类型。"""
    if head.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp"
    if head[:6] in (b"GIF87a", b"GIF89a"):
        return "image/gif"
    if head[4:8] == b"ftyp":
        if head[8:12] == b"qt  ":
            return "video/quicktime"
        # HEIC、AVIF 也用 ftyp 开头，但不是视频
        return None if head[8:12] in (b"heic", b"heix", b"mif1", b"msf1", b"avif") else "video/mp4"
    if head.startswith(b"\x1a\x45\xdf\xa3"):
        return "video/webm"
    return None


def _public(r: sqlite3.Row) -> dict:
    return {
        "id": r["id"],
        "kind": KINDS[r["mime"]],
        "mime": r["mime"],
        "url": f"/api/media/{r['id']}",
        "caption": r["caption"],
        "credit": r["credit"],
        "source_url": r["source_url"],
    }


def of_item(conn: sqlite3.Connection, item_id: int) -> list[dict]:
    return [_public(r) for r in conn.execute("SELECT * FROM media WHERE item_id = ? ORDER BY id", (item_id,))]


def add(
    conn: sqlite3.Connection, item_id: int, upload: Path, caption: str = "", credit: str = "", source_url: str = ""
) -> dict:
    """登记一份已经写到 media/ 里的临时文件，并改成正式文件名。"""
    with upload.open("rb") as f:
        mime = sniff(f.read(16))
    if mime is None:
        raise api_error(415, "unsupported_media", TYPES)
    if source_url and not source_url.startswith(("http://", "https://")):
        raise api_error(422, "bad_source_url", "来源链接要以 http:// 或 https:// 开头。")
    cursor = conn.execute(
        "INSERT INTO media (item_id, mime, caption, credit, source_url, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        (item_id, mime, caption.strip(), credit.strip(), source_url, db.now()),
    )
    upload.replace(folder() / str(cursor.lastrowid))
    return _public(conn.execute("SELECT * FROM media WHERE id = ?", (cursor.lastrowid,)).fetchone())


def find(conn: sqlite3.Connection, user_id: int, media_id: int) -> tuple[Path, str]:
    """素材是私密内容，只有这件事的主人能看。"""
    found = conn.execute(
        "SELECT m.mime FROM media m JOIN items i ON i.id = m.item_id WHERE m.id = ? AND i.user_id = ?",
        (media_id, user_id),
    ).fetchone()
    path = folder() / str(media_id)
    if found is None or not path.is_file():
        raise not_found("素材")
    return path, found["mime"]


def delete(conn: sqlite3.Connection, user_id: int, media_id: int) -> None:
    find(conn, user_id, media_id)
    conn.execute("DELETE FROM media WHERE id = ?", (media_id,))


def sweep(conn: sqlite3.Connection) -> None:
    """删掉数据库里已经没有登记的文件。在提交之后调用，回滚时才不会误删。"""
    known = {str(r["id"]) for r in conn.execute("SELECT id FROM media")}
    for path in folder().iterdir():
        if path.name.isdigit() and path.name not in known:
            path.unlink(missing_ok=True)
