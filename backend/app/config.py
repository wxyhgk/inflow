import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIST = ROOT / "frontend" / "dist"


def db_path() -> Path:
    """每次读取环境变量，方便测试指向临时数据库。"""
    return Path(os.environ.get("LIFELIST_DB", ROOT / "backend" / "data" / "lifelist.db"))


def lan() -> bool:
    """局域网模式：同一个 Wi-Fi 下的人不用登录就能读写。只由 run.py --lan 打开。"""
    return os.environ.get("LIFELIST_LAN") == "1"
