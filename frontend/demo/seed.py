"""把演示要用的数据和规则从后端导出成 seed.json：全是虚构人物，用的是临时数据库。用法：python3 -B frontend/demo/seed.py"""
import json
import os
import sqlite3
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))
MORE = ["给家里做一桌菜", "养一只猫", "看了一夜星星", "和朋友露营", "去看海", "学会弹吉他", "学会游泳", "跑完十公里"]
GETS = ["health", "meta", "me", "quotes/today"]

with socket.socket() as probe:
    probe.bind(("127.0.0.1", 0))
    port = probe.getsockname()[1]
with tempfile.TemporaryDirectory() as tmp:
    env = {**os.environ, "LIFELIST_DB": f"{tmp}/demo.db", "LIFELIST_MODELS": "0"}
    server = subprocess.Popen([sys.executable, "-B", str(ROOT / "run.py"), "--port", str(port)], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        http = httpx.Client(base_url=f"http://127.0.0.1:{port}/api/", transport=httpx.HTTPTransport(retries=5), trust_env=False)
        for _ in range(60):
            try:
                http.get("health")
                break
            except httpx.HTTPError:
                time.sleep(0.25)
        seed = {name: http.get(name).json() for name in GETS}
        for title in MORE:
            http.post("items", json={"title": title, "status": "done"}).raise_for_status()
        seed["items"] = http.get("items").json()["items"]
        seed["quotes"] = {}
        for item in seed["items"]:
            quote = http.get(f"items/{item['id']}/quote").json()["quote"]
            if quote:
                seed["quotes"].setdefault(item["scene"]["icon"], quote)
        db = sqlite3.connect(env["LIFELIST_DB"])
        db.row_factory = sqlite3.Row
        me = seed["me"]["id"]
        seed["people"] = {r["id"]: dict(r) for r in db.execute(
            "SELECT id, display_name, city, bio, avatar_hue, (SELECT COUNT(*) FROM items WHERE user_id = users.id AND status = 'done') AS done FROM users WHERE id != ?", (me,))}
        seed["profiles"] = [dict(r) for r in db.execute(
            "SELECT user_id, activity_key, need_key, share_note FROM match_profiles WHERE active = 1 AND user_id != ? ORDER BY user_id", (me,))]
        db.close()
    finally:
        server.terminate()
        server.wait()

from app.services import connections, deep_links, explorations, matching, needs, scenes, shows  # noqa: E402

seed |= {
    "needs": {"phrases": needs.PHRASES, "reasons": needs.REASONS, "none": needs.NO_EVIDENCE, "negated": needs.NEGATED.pattern,
              "support": needs.SUPPORT.pattern, "notice": needs.SUPPORT_NOTICE},
    "questions": explorations.QUESTIONS,
    "rule": matching.RULE,
    "replies": {"activity": connections.ACTIVITY_REPLIES, "need": connections.NEED_REPLIES, "last": connections.LAST_REPLY},
    "deep": {"layers": deep_links.LAYERS, "small": deep_links.SMALL_THINGS, "meaning": deep_links.MEANINGS, "company": deep_links.COMPANY},
    "clues": scenes.CLUES,
    "casts": shows.CASTS,
}
(Path(__file__).parent / "seed.json").write_text(json.dumps(seed, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(len(seed["items"]), "件事", len(seed["profiles"]), "位可能同路的人")
