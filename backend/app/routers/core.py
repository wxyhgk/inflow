import hashlib
import uuid

from fastapi import APIRouter, Depends

from .. import catalog, clock, config, db, safe, seed
from ..deps import Conn, Me, owner_only
from ..services import media

router = APIRouter(tags=["core"])


@router.get("/health")
def health():
    """App 靠 service 确认没连错，靠 id 在换了 Wi-Fi、地址变了之后仍认得这台电脑。"""
    here = f"{uuid.getnode()}:{config.db_path().resolve()}"
    return {
        "status": "ok", "service": "lifelist", "id": hashlib.sha256(here.encode()).hexdigest()[:16],
        "mic_port": safe.port(),  # 手机要用麦克风，得从这个加密的入口进
    }


@router.get("/meta")
def meta():
    return {
        "year": clock.current_year(),
        "needs": [{"key": k, **v} for k, v in catalog.NEEDS.items()],
        "activities": [{"key": k, "label": v} for k, v in catalog.ACTIVITIES.items()],
        "simulated": catalog.SIMULATED,
    }


@router.get("/me")
def me(conn: Conn, user_id: Me):
    found = db.row(
        conn.execute(
            "SELECT id, display_name, city, bio, avatar_hue, is_me FROM users WHERE id = ?", (user_id,)
        ).fetchone()
    )
    owner = bool(found.pop("is_me"))
    return {**found, "owner": owner}


@router.post("/demo/reset", dependencies=[Depends(owner_only)])
def reset(conn: Conn):
    seed.reset_and_seed(conn)
    conn.commit()
    media.sweep(conn)
    return {"ok": True}
