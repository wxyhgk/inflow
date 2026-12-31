"""这台 Mac 上的本地模型：一个能力一个文件。全部离线运行，不下载，也不调用云端。

hear.py 听（whisper，独立子进程）；chat.py 说（Ollama 里的对话模型，本来就是另一个进程）。
推理都不在网页服务的进程里：模型崩溃或显存不够时，清单和树照常能用，也不会卡住别人的请求。
"""

from . import chat, hear, switch


def warm() -> None:
    """提前加载，免得现场第一个人等。可以放在后台线程里调用；没有模型时安静返回。"""
    if not switch.on():
        return
    hear.warm()
    chat.warm()
