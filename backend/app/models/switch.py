"""总开关：LIFELIST_MODELS=1 才会用本机模型。没有打开时一律当作没有模型，测试因此不会加载几个 GB。"""

import os


def on() -> bool:
    return os.environ.get("LIFELIST_MODELS") == "1"
