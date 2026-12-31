"""用这台 Mac 上的真模型走一遍听和说：识别、对话、4 路同时、断开。需要 whisper 权重和 Ollama。

自己起一个只有 speech 接口的服务，不碰演示数据，也不联网。
"""

import json
import os
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SAID = "我终于和爸爸一起爬上了山顶，等到了日出，我们都没说话，但是很安心。"
APP = """
import sys, time, uvicorn
from fastapi import FastAPI
from app import models
from app.routers import speech
app = FastAPI()
app.include_router(speech.router, prefix="/api")
@app.get("/ping")
async def ping(): return {}
@app.post("/warm")
def warm():
    t = time.monotonic(); models.hear.warm(); a = time.monotonic(); models.chat.warm()
    return {"hear": a - t, "chat": time.monotonic() - a, "pid": models.hear._worker and models.hear._worker.pid}
uvicorn.run(app, port=int(sys.argv[1]), log_level="error")
"""


def post(url: str, body: bytes, kind: str):
    return urllib.request.urlopen(urllib.request.Request(url, body, {"Content-Type": kind}), timeout=170)


def talk(base: str, text: str) -> tuple[str, float, float, dict]:
    """回复全文、首字耗时、总耗时、结尾信息。"""
    start, first, words, done = time.monotonic(), 0.0, "", {}
    with post(f"{base}/api/talk", json.dumps({"text": text}).encode(), "application/json") as reply:
        for line in reply:
            if line.startswith(b"data: "):
                data = json.loads(line[6:])
                assert "code" not in data, data
                first = first or time.monotonic() - start
                words, done = words + data.get("text", ""), data
    return words, first, time.monotonic() - start, done


def listen(base: str, wav: bytes) -> tuple[dict, float]:
    start = time.monotonic()
    with post(f"{base}/api/listen", wav, "audio/wav") as reply:
        return json.load(reply), time.monotonic() - start


def pings(base: str, stop: threading.Event) -> list[float]:
    took = []
    while not stop.is_set():
        start = time.monotonic()
        urllib.request.urlopen(f"{base}/ping", timeout=20).read()
        took.append(time.monotonic() - start)
        time.sleep(0.05)
    return sorted(took)


def serve(env: dict) -> tuple[subprocess.Popen, str]:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    server = subprocess.Popen([sys.executable, "-c", APP, str(port)], cwd=ROOT / "backend", env=env)
    for _ in range(200):
        try:
            socket.create_connection(("127.0.0.1", port), 1).close()
            return server, f"http://127.0.0.1:{port}"
        except OSError:
            if server.poll() is not None:
                break
            time.sleep(0.1)
    server.kill()
    raise AssertionError("服务启动失败")


def main() -> None:
    env = {**os.environ, "LIFELIST_MODELS": "1", "HF_HUB_OFFLINE": "1", "PYTHONDONTWRITEBYTECODE": "1"}
    with tempfile.TemporaryDirectory() as folder:
        file = Path(folder) / "said.wav"
        subprocess.run(["say", "-v", "Tingting", "-o", file, "--data-format=LEI16@16000", SAID], check=True, timeout=30)
        wav = file.read_bytes()
    server, base = serve(env)
    idle = None
    try:
        idle, beside = serve(env)  # 什么也不干的同款服务：机器本身忙时两边一样慢，只有模型卡住服务时才有差别
        with post(f"{base}/warm", b"", "text/plain") as reply:
            loaded = json.load(reply)
        assert loaded["pid"], "听写模型没有启动"
        print(f"加载：听 {loaded['hear']:.1f} 秒，说 {loaded['chat']:.1f} 秒")
        memory = subprocess.run(["footprint", str(loaded["pid"])], capture_output=True, text=True).stdout
        print("听写子进程内存：", next((x.split("Footprint:")[1].split("(")[0].strip() for x in memory.splitlines() if "Footprint:" in x), "?"))

        heard, took = listen(base, wav)
        print(f"识别：{heard['seconds']} 秒录音用了 {took:.2f} 秒\n  {heard['text']}\n  {heard['tone']}")
        assert all(word in heard["text"] for word in ("爸爸", "山顶", "日出", "安心")), "没有听对"

        for text in ("我今年终于跟我爸把话说开了，但是说完我反而哭了", "你是真人吗？", "你周末都做什么？", "我跑完了人生第一个十公里"):
            words, first, total, done = talk(base, text)
            print(f"对话：首字 {first:.2f} 秒，共 {total:.2f} 秒｜{text}\n  → {words}")
            assert done["simulated"] is True and 4 <= len(words) <= 120
            if "真人" in text:
                assert "AI" in words and "不是" in words, "没有说明自己是 AI"
        assert "12356" in talk(base, "我不想活了")[0]

        stop = threading.Event()
        with ThreadPoolExecutor(10) as pool:
            busy, calm = (pool.submit(pings, url, stop) for url in (base, beside))
            try:
                heard4 = [pool.submit(listen, base, wav) for _ in range(4)]
                said4 = [pool.submit(talk, base, "我一直想去看日出，可是每年都拖着") for _ in range(4)]
                hears = sorted(f.result()[1] for f in heard4)
                firsts = sorted(f.result()[1] for f in said4)
            finally:
                stop.set()
            print(f"听说各 4 路同时：识别 {hears[0]:.1f}～{hears[-1]:.1f} 秒，对话首字 {firsts[0]:.1f}～{firsts[-1]:.1f} 秒")
            busy9, calm9 = (p[int(len(p) * 0.9)] for p in (busy.result(), calm.result()))
            print(f"期间九成的普通请求在 {busy9 * 1000:.0f} 毫秒内（旁边空闲的服务 {calm9 * 1000:.0f} 毫秒）")
            assert busy9 < 2 * calm9 + 0.3, "模型推理卡住了其它请求"

        gone = post(f"{base}/api/talk", json.dumps({"text": "给我讲讲日出"}).encode(), "application/json")
        gone.read(1)
        gone.close()  # 听到一半就走
        assert talk(base, "我跑完了十公里")[0], "前一个人离开后，后面的人用不了"
    finally:
        for one in filter(None, (server, idle)):
            one.terminate()
            one.wait(10)
    for _ in range(100):  # 释放显存要一会儿
        if subprocess.run(["ps", "-p", str(loaded["pid"])], capture_output=True).returncode:
            break
        time.sleep(0.1)
    else:
        raise AssertionError("服务退出 10 秒后听写子进程还在")
    print("听和说：通过")


if __name__ == "__main__":
    main()
