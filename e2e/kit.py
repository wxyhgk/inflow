"""各段共用的部分：起服务、开页面、截图、点击，以及用接口准备前置数据。"""

import os
import socket
import struct
import subprocess
import sys
import tempfile
import zlib
from contextlib import contextmanager
from pathlib import Path

import httpx
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
TITLE = "和爸爸一起看一次山顶日出"


# 当作已经挑过样子，首页不再自己打开「换个样子」
PICKED = "if (localStorage.getItem('lifelist-world') === null) localStorage.setItem('lifelist-world', 'island')"


class Kit:
    def __init__(self, page, base, http, out, problems):
        self.page, self.base, self.http, self.out, self.problems = page, base, http, out, problems
        self.count = 0

    # ---------- 页面 ----------

    def goto(self, path):
        self.page.goto(f"{self.base}/#{path}")

    def shot(self, name):
        self.count += 1
        self.page.wait_for_timeout(1200)  # 等天色和字显现完
        wide = self.page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        assert wide <= 0, f"{name} 横向溢出 {wide}px"
        self.page.screenshot(path=self.out / f"{self.count:02}-{name}.png")
        print("  ✓", name, flush=True)

    def click(self, name, exact=False):
        self.page.get_by_role("button", name=name, exact=exact).first.click()

    @contextmanager
    def refused(self, status):
        """里面的操作应当被后端拒绝：浏览器会为它记一条报错，这一条不算问题。"""
        with self.page.expect_response(lambda r: r.status == status):
            yield
        self.page.wait_for_timeout(100)
        mine = [p for p in self.problems if f"status of {status}" in p]
        assert len(mine) == 1, mine
        self.problems.remove(mine[0])

    def confirm(self, name):
        self.page.get_by_role("alertdialog").get_by_role("button", name=name, exact=True).click()

    def device(self, open_):
        """设备平时收在角落，先打开或收起。"""
        toggle = self.page.locator(".app-device-toggle")
        if (toggle.get_attribute("aria-expanded") == "true") != open_:
            toggle.click()

    @property
    def screen(self):
        return self.page.get_by_role("group", name="圆屏")

    @property
    def title(self):
        return self.page.get_by_role("heading", level=1)

    @property
    def lamps(self):
        """画面上的每一件事，给键盘和读屏用的那一份。"""
        return self.page.locator(".tree-list").get_by_role("button")

    # ---------- 接口 ----------

    def api(self, method, path, body=None):
        response = self.http.request(method, f"{self.base}/api{path}", json=body)
        response.raise_for_status()
        return response.json() if response.content else None

    def item(self, title=TITLE):
        return next(i for i in self.api("GET", "/items")["items"] if i["title"] == title)

    def done(self, *titles):
        for title in titles:
            self.api("POST", "/items", {"title": title, "status": "done"})

    def explored(self):
        """主线那件事已经探索完、本人确认了「陪伴」。返回探索的 id。"""
        id_ = self.api("POST", "/explorations", {"item_id": self.item()["id"]})["id"]
        for answer in ["爸爸在旁边，很安心", "总说忙，一拖再拖", "怕以后没有机会再和他一起待着"]:
            self.api("POST", f"/explorations/{id_}/answers", {"answer": answer})
        self.api("POST", f"/explorations/{id_}/confirm", {"need_key": "companionship"})
        return id_

    def matching(self):
        """在 explored 的基础上开启了匹配。"""
        id_ = self.explored()
        self.api("PUT", "/matches/profile", {"exploration_id": id_, "share_note": "想找人一起等天亮。", "active": True})

    def connected(self):
        """在 matching 的基础上，和第一位同频的人接通了连接。"""
        self.matching()
        first = self.api("GET", f"/matches?exploration_id={self.item()['exploration']['id']}")["matches"][0]
        made = self.api("POST", "/connections", {
            "target_user_id": first["user"]["id"], "activity_key": first["activity"]["key"],
            "need_key": first["need"]["key"], "message": "你好",
        })
        self.api("POST", f"/connections/{made['id']}/simulate-response", {"accept": True})


def png(size=64, color=(255, 138, 61)):
    """现画一张纯色小图。"""
    chunk = lambda kind, data: struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    rows = (b"\0" + bytes(color) * size) * size
    head = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", head) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


MIC = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"]  # 浏览器自带的假麦克风，只会嘀嘀响


@contextmanager
def opened(out: Path, mobile: bool):
    """临时数据库的服务加一个无头浏览器页面；结束时确认没有报错，也没有连到外面。"""
    base = f"http://127.0.0.1:{_free_port()}"
    with tempfile.TemporaryDirectory() as tmp:
        server = subprocess.Popen(
            [sys.executable, "-B", str(ROOT / "run.py"), "--port", base.rsplit(":", 1)[1]],
            env={**os.environ, "LIFELIST_DB": str(Path(tmp) / "e2e.db")},
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        try:
            with httpx.Client(transport=httpx.HTTPTransport(retries=20), trust_env=False) as http:  # 等服务启动
                http.get(base + "/api/health").raise_for_status()
                with sync_playwright() as p:
                    # Mac 上用真的显卡画天光；软件渲染会占满处理器，动画也会慢下来
                    browser = p.chromium.launch(args=[*MIC, *["--use-angle=metal"] * (sys.platform == "darwin")])
                    size = {"width": 375, "height": 812} if mobile else {"width": 1360, "height": 900}
                    page = browser.new_page(viewport=size, locale="zh-CN", has_touch=mobile)
                    page.add_init_script(PICKED)
                    page.set_default_timeout(8000)
                    expect.set_options(timeout=8000)
                    problems = []
                    page.on("pageerror", lambda e: problems.append(f"脚本错误：{e}"))
                    page.on("console", lambda m: problems.append(f"控制台：{m.text}") if m.type == "error" else None)
                    page.on("request", lambda r: None if r.url.startswith((base, "data:")) else problems.append(f"外部请求：{r.url}"))
                    try:
                        yield Kit(page, base, http, out, problems)
                    except Exception:
                        page.screenshot(path=out / "停在这里.png")
                        print("\n".join(problems))
                        raise
                    finally:
                        browser.close()
                    assert not problems, "\n".join(problems)
        finally:
            server.terminate()
            server.wait()
