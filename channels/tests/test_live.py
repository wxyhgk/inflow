"""真实的后端进程和临时数据库，用终端渠道走一遍。"""

import os
import subprocess
import sys
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "e2e/live"))

from service import running, workspace  # noqa: E402

LINES = """\
跑完了五公里
好
想去看海
陪妈妈看日出
做过
#小红 你好
#小红 附近
#小红 我不想活了
#小红 离开
#小红 确认离开
#小红@群 你好
#小红@群 爬过一次泰山
"""


def talk(platform, base, data, lines=""):
    return subprocess.run(
        [sys.executable, "-B", "-m", "channels", platform, "--backend", base, "--data", str(data)],
        cwd=ROOT, input=lines, capture_output=True, text=True, timeout=60, env={**os.environ, "PYTHONUTF8": "1"},
    )


def test_a_whole_conversation(tmp_path):
    with workspace() as env, running(env) as base:
        with httpx.Client(base_url=base + "/api", trust_env=False) as http:
            notice = http.get("/join").json()["notice"]
            owner = http.get("/items").json()["items"]
            done = talk("fake", base, tmp_path, LINES)
            replies = done.stdout.strip().split("\n\n")
            assert done.returncode == 0, done.stderr
            assert replies.count(notice) == 3  # 我、小红、群里的小红，各在第一次回复里看到一次
            text = done.stdout  # 小红身边：我，和刚看过清单的电脑主人
            for expected in (
                "一盏灯亮了：跑完了五公里", "记下了一件想做的事：去看海", "一盏灯亮了：陪妈妈看日出",
                "附近有 2 个人。", "12356", "你的内容都删掉了",
            ):
                assert expected in text, expected
            assert replies[-1] == "一盏灯亮了。"
            assert http.get("/items").json()["items"] == owner  # 没有记到这台电脑的主人名下
            assert len(http.get("/nearby").json()["people"]) == 2  # 离开的小红不在了
            assert "五公里" not in done.stderr


def test_platforms_say_what_is_missing(tmp_path):
    for platform, hint in (("qq", "qq.json"), ("weixin", "--login")):
        done = talk(platform, "http://127.0.0.1:9", tmp_path)
        assert done.returncode == 1 and hint in done.stderr and "Traceback" not in done.stderr
