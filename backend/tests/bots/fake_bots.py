"""代替 python -m channels serve：机器人进程是真的，微信是假的。第几张码就是第几个人，扫完就发来一句话。"""

import asyncio
import json
import logging
import sys
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))

from channels.__main__ import only_one, serve  # noqa: E402
from channels.platforms import weixin  # noqa: E402

codes, polls, waiting = 0, {}, {}


async def http(request):
    global codes
    name = request.url.path.removeprefix("/ilink/bot/")
    if name == "get_bot_qrcode":
        codes += 1
        return httpx.Response(200, json={"qrcode": str(codes), "qrcode_img_content": f"https://liteapp.test/{codes}"})
    if name == "get_qrcode_status":
        n = request.url.params["qrcode"]
        polls[n] = polls.get(n, 0) + 1
        if polls[n] < 20:
            return httpx.Response(200, json={"status": "wait"})
        waiting[f"Bearer SECRET-{n}"] = [{
            "message_id": n, "from_user_id": f"P{n}", "message_type": 1, "context_token": "c",
            "item_list": [{"type": 1, "text_item": {"text": f"跑完了第{n}圈"}}],
        }]
        return httpx.Response(200, json={
            "status": "confirmed", "bot_token": f"SECRET-{n}", "ilink_bot_id": f"b{n}", "baseurl": "https://wx.test", "ilink_user_id": f"P{n}"})
    if name == "getupdates":
        await asyncio.sleep(0.02)
        return httpx.Response(200, json={"msgs": waiting.pop(request.headers["authorization"], [])})
    if name == "sendmessage":
        with (data / "sent.jsonl").open("a") as f:
            f.write(json.dumps(json.loads(request.content)["msg"], ensure_ascii=False) + "\n")
    if name == "msg/notifystop":
        (data / "bye").touch()
    return httpx.Response(200, json={"ret": 0, "message_id": 1})


data, backend = Path(sys.argv[1]), sys.argv[2]
logging.basicConfig(level=logging.INFO, format="%(message)s", handlers=[logging.FileHandler(data / "log")])
lock = only_one(data, "weixin")
channel = weixin.Platform(data, "https://wx.test", httpx.MockTransport(http), 0.02)
channel.look = 0.02
asyncio.run(serve([channel], data, backend))
