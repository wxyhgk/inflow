"""模块之间的规矩：只往下引用，没有环，各写各的表，附加功能拿得掉。"""

import ast
import re
import shutil
import subprocess
import sys
from collections import defaultdict
from pathlib import Path
from types import ModuleType

import pytest
from app import hooks, parts

APP = Path(parts.__file__).parent
FILES = {".".join(p.relative_to(APP).with_suffix("").parts).removesuffix(".__init__"): p for p in APP.rglob("*.py")}

# 主线用到的服务。其余都是附加功能，主线不能引用它们。
MAINLINE = {
    "users", "pairs", "scenes", "needs", "media", "items", "explorations", "matching", "connections", "deep_links",
    "people", "insight", "neighbours",
}
SERVICES = {name.split(".")[1] for name in FILES if name.startswith("services.")}
FEATURES = SERVICES - MAINLINE
# 附加功能之间确实要用到的
TOGETHER = {("device", "twins"), ("surprises", "bonds"), ("bonds", "ties"), ("walls", "places"), ("walls", "bonds"), ("walls", "five"), ("walls", "rogue"), ("shows", "walls"), ("picks", "talk"), ("live", "insight"), ("reply", "insight")}


def _imports() -> dict[str, set[str]]:
    graph = defaultdict(set)
    for name, path in FILES.items():
        inside = path.relative_to(APP).parent.parts
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if isinstance(node, ast.ImportFrom) and node.level:
                base = [*inside[: len(inside) - node.level + 1], *((node.module or "").split(".") if node.module else [])]
                for alias in node.names:
                    full = ".".join([*base, alias.name])
                    graph[name].add(full if full in FILES else ".".join(base))
    return graph


GRAPH = _imports()


def test_nothing_goes_in_circles():
    def walk(name, path):
        for other in GRAPH[name]:
            assert other not in path, " → ".join([*path, other])
            walk(other, [*path, other])

    for name in list(GRAPH):
        walk(name, [name])


def test_services_never_look_up():
    up = {"main", "deps", "hosts", "board", "mcp_server", "seed"}
    bad = [(a, b) for a, to in GRAPH.items() if a.startswith("services.") for b in to if b in up or b.startswith(("routers", "abilities"))]
    assert not bad


def test_the_main_line_does_not_need_any_feature():
    bad = []
    for name, to in GRAPH.items():
        layer, _, part = name.partition(".")
        for other in (o.removeprefix("services.") for o in to if o.startswith("services.")):
            if other not in FEATURES or other == part or (part, other) in TOGETHER:
                continue
            if layer == "services" or (layer == "routers" and part in parts.CORE) or name in ("main", "deps"):
                bad.append(f"{name} → {other}")
    assert not bad


def test_each_table_is_written_by_one_module():
    writers = defaultdict(set)
    for name, path in FILES.items():
        if name not in ("seed", "db"):  # 演示数据和清空是例外
            for table in re.findall(r"(?:INSERT (?:OR \w+ )?INTO|UPDATE|DELETE FROM) ([a-z_]+)", path.read_text(encoding="utf-8")):
                writers[table].add(name)
    writers.pop("SET", None)
    assert {t: w for t, w in writers.items() if len(w) > 1} == {}


def test_a_broken_feature_stops_alone_but_a_broken_core_is_loud(tmp_path, monkeypatch, caplog):
    folder = tmp_path / "somewhere"
    folder.mkdir()
    (folder / "__init__.py").write_text("")
    (folder / "good.py").write_text("ok = 1")
    (folder / "broken.py").write_text("raise RuntimeError('坏了')")
    monkeypatch.syspath_prepend(tmp_path)
    package = __import__("somewhere")
    assert isinstance(package, ModuleType)
    assert [m.__name__ for m in parts.load(package)] == ["somewhere.good"]
    assert "broken" in caplog.text
    (folder / "items.py").write_text("raise RuntimeError('坏了')")
    with pytest.raises(RuntimeError):
        parts.load(package)


def test_every_feature_in_the_folder_loads(caplog):
    from app import routers, services

    for package in (routers, services):
        parts.load(package)
    assert "没有装上" not in caplog.text


def test_unknown_notifications_are_refused():
    with pytest.raises(ValueError):
        hooks.on("没有这件事")
    with pytest.raises(ValueError):
        hooks.emit("没有这件事", None)


def test_the_app_still_works_after_deleting_every_feature(tmp_path):
    """在副本里真的删掉所有附加功能，再走一遍记下、探索、完成。"""
    shutil.copytree(APP, tmp_path / "backend" / "app", ignore=shutil.ignore_patterns("__pycache__"))
    shutil.copytree(APP.parents[1] / "shared", tmp_path / "shared")
    copy = tmp_path / "backend" / "app"
    for part in FEATURES:
        (copy / "services" / f"{part}.py").unlink()
        (copy / "routers" / f"{part}.py").unlink(missing_ok=True)
    shutil.rmtree(copy / "models")
    script = """
from fastapi.testclient import TestClient
from app.main import app, features
with TestClient(app) as c:
    item = c.post("/api/items", json={"title": "学会游泳"}).json()["id"]
    e = c.post("/api/explorations", json={"item_id": item}).json()
    assert e["status"] == "active", e
    assert c.patch(f"/api/items/{item}", json={"status": "done"}).json()["status"] == "done"
    assert c.get(f"/api/explorations/{e['id']}").json()["status"] == "abandoned"
    assert c.get("/api/device").status_code == 404
print(len(features))
"""
    env = {"PATH": "/usr/bin:/bin", "LIFELIST_DB": str(tmp_path / "t.db"), "PYTHONDONTWRITEBYTECODE": "1"}
    done = subprocess.run([sys.executable, "-c", script], cwd=tmp_path / "backend", env=env, capture_output=True, text=True, timeout=60)
    assert done.returncode == 0, done.stderr[-2000:]
