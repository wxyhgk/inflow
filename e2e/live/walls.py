"""拼屏的实时部分：顺序和涟漪马上送到每块屏，断开后让出位置。"""

import json
import queue
import threading
import time

import httpx
from service import running, workspace

SCREEN = {"width": 390, "height": 844, "mm": 0.16}


def listen(base, code, device):
    """后台收这块屏的推送，给出队列和停止的办法。"""
    got, client = queue.Queue(), httpx.Client(trust_env=False, timeout=30)

    def work():
        try:
            with client.stream("GET", f"{base}/api/walls/{code}/devices/{device}/events") as stream:
                for line in stream.iter_lines():
                    if line.startswith("data: "):
                        got.put((time.monotonic(), json.loads(line[6:])))
        except (httpx.HTTPError, RuntimeError):
            pass

    threading.Thread(target=work, daemon=True).start()
    return got, client


def wait(got, condition, seconds=5):
    end = time.monotonic() + seconds
    while True:
        at, wall = got.get(timeout=max(0.01, end - time.monotonic()))
        if condition(wall):
            return at, wall


with workspace() as env, running(env) as base, httpx.Client(base_url=base + "/api", trust_env=False) as api:
    first = api.post("/walls", json={**SCREEN, "name": "左"}).json()
    code = first["wall"]["code"]
    ids = [first["device_id"]] + [
        api.post(f"/walls/{code}/devices", json={**SCREEN, "name": n}).json()["device_id"] for n in ("中", "右")
    ]
    screens = [listen(base, code, i) for i in ids]
    for got, _ in screens:
        wait(got, lambda w: len(w["devices"]) == 3)
    print("✓ 三块屏都收到同一个世界")

    sent = time.monotonic()
    api.post(f"/walls/{code}/ripple", json={"x": 50})
    slowest = max(wait(got, lambda w: w["ripple"])[0] for got, _ in screens) - sent
    assert slowest < 1, f"涟漪用了 {slowest:.2f} 秒才送到"
    print(f"✓ 涟漪 {slowest * 1000:.0f} 毫秒内送到每块屏")

    api.post(f"/walls/{code}/devices/{ids[2]}/move", json={"step": -1})
    for got, _ in screens:
        wait(got, lambda w: [d["name"] for d in w["devices"]] == ["左", "右", "中"])
    print("✓ 换顺序马上生效")

    # 假装是一种感应：先传暗号，再报位置（现在是 左、右、中）
    api.post(f"/walls/{code}/devices/{ids[0]}/signal", json={"data": "听到了吗"})
    heard = wait(screens[1][0], lambda w: "data" in w)[1]
    assert heard == {"from": ids[0], "data": "听到了吗"}, heard
    api.post(f"/walls/{code}/devices/{ids[1]}/sensed", json={"to": ids[2], "dx": 90, "dy": 12})
    for got, _ in screens:
        wait(got, lambda w: [d["name"] for d in w.get("devices", [])] == ["左", "中", "右"] and w["devices"][2]["lift"] == 12)
    print("✓ 感应到的暗号和位置都送到了")

    api.delete(f"/walls/{code}/devices/{ids[2]}")
    wait(screens[0][0], lambda w: len(w["devices"]) == 2)
    screens[1][1].close()
    wait(screens[0][0], lambda w: len(w["devices"]) == 1, 20)
    print("✓ 离开或断线后让出位置")
    screens[0][1].close()
