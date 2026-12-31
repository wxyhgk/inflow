import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


@pytest.fixture(autouse=True)
def _isolated(tmp_path, monkeypatch):
    """每个测试用自己的临时数据库和固定日期，绝不碰演示数据。"""
    monkeypatch.setenv("LIFELIST_DB", str(tmp_path / "test.db"))
    monkeypatch.setenv("LIFELIST_TODAY", "2026-12-30")


@pytest.fixture
def conn():
    """已建表并写入虚构数据的连接。"""
    from app import db, seed

    c = db.connect()
    db.init_db(c)
    seed.seed(c)
    c.commit()
    yield c
    c.close()


@pytest.fixture
def client():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as c:
        yield c
