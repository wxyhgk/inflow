"""逐帧画出来：python3 render.py 页面目录 输出目录 [--at 拍,拍…] [--span 起拍,止拍] [--fps 60] [--jobs 3]"""
import argparse, base64, functools, http.server, threading, time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from playwright.sync_api import sync_playwright

BEAT, BEATS = 60 / 110, 102


def work(url, out, shots):
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--use-angle=metal"])
        page = browser.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
        page.on("pageerror", lambda e: print("错", (e.stack or str(e))[:600], flush=True))
        page.goto(url)
        page.wait_for_function("window.ready", timeout=8000)
        page.evaluate("ready()")
        began = time.time()
        for name, t in shots:
            (out / f"{name}.jpg").write_bytes(base64.b64decode(page.evaluate("(t) => shot(t)", t)))
        browser.close()
        return len(shots), round(time.time() - began, 1)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("page"), a.add_argument("out")
    a.add_argument("--at"), a.add_argument("--fps", type=int, default=60), a.add_argument("--jobs", type=int, default=3)
    a.add_argument("--span", default=f"0,{BEATS}")
    o = a.parse_args()
    out = Path(o.out)
    out.mkdir(parents=True, exist_ok=True)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=o.page))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    if o.at:
        shots = [(f"b{float(b):06.2f}", float(b) * BEAT) for b in o.at.split(",")]
    else:
        lo, hi = (round(float(b) * BEAT * o.fps) for b in o.span.split(","))
        shots = [(f"{i:05d}", i / o.fps) for i in range(lo, hi)]
    # 一段一段交错着分，几个浏览器同时画完
    size = max(1, min(60, -(-len(shots) // o.jobs)))
    parts = [[] for _ in range(o.jobs)]
    for i in range(0, len(shots), size):
        parts[(i // size) % o.jobs] += shots[i:i + size]
    with ProcessPoolExecutor(o.jobs) as pool:
        for done in [pool.submit(work, f"http://127.0.0.1:{server.server_port}/", out, part) for part in parts if part]:
            print(*done.result(), flush=True)
    server.shutdown()
