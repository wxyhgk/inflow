"""在微信或 QQ 里跟机器人说一句话，就记进 LifeList。

独立进程，只通过现有的 HTTP 接口工作。现场用时由后端带着一起启动，在网页 #/bots 扫码，扫完就能用：

    python3 run.py --lan --bots

也可以先启动后端，再从项目根目录单独运行一个：

    python3 -m channels fake              终端里试，不联网
    python3 -m channels weixin --login    在终端里扫码绑定微信
    python3 -m channels weixin            微信 ClawBot，每人扫自己的一张码
    python3 -m channels qq                QQ 官方机器人，用扫过码的，或手工填的 channels/data/qq.json

base.py 是统一接口，talk.py 决定怎么回，record.py 看懂聊天记录，hub.py 是 run.py --bots 带起的那个进程，
platforms/ 里一个文件一个平台。加平台只要放一个新文件，里面写 class Platform(Channel)；
能在网页上扫码的，把 scannable 设成 True，写好 bind、save、owner_of，再到 backend/app/services/bots.py 的 LABELS 里加名字。
"""
