"""虚构的演示数据。人物、经历和语气全部是编的；id 与匹配关系见 docs/CONTRACT.md §6。

日期都由 clock.current_year() 推算，并且只落在往年，所以哪天运行都不会出现「未来」的记录。
"""

import json
import sqlite3

from . import clock, db, hooks


def _done(title: str, note: str, planned: int, finished: int, day: str, activity: str | None = None) -> dict:
    """planned / finished 是「几年前」；day 是 MM-DD。计划和做成不一定在同一年。"""
    return {"title": title, "note": note, "planned": planned, "finished": finished, "day": day, "regret": 0, "activity": activity}


def _open(title: str, note: str, regret: int, activity: str | None = None, planned: int = 0) -> dict:
    return {"title": title, "note": note, "planned": planned, "finished": None, "day": None, "regret": regret, "activity": activity}


PEOPLE: list[dict] = [
    {
        "id": 1, "name": "林晚", "city": "杭州", "hue": 188, "is_me": True,
        "bio": "虚构人物。图书编辑，改别人的稿子比写自己的快。",
        "items": [
            _open("和爸爸一起看一次山顶日出", "路线查好了，头灯也买了两只。四月说等天暖，十月说等不下雨，最后一只都没拆封。", 3, "sunrise_hike"),
            _open("把那篇写了一半的小说写完", "停在第七章，女主角在渡口等船，等了快一年。", 2, "write_story"),
            _open("一个人去泉州住五天", "请假单填过一次，又自己撤回了。", 2, "solo_trip"),
            _open("学会外婆的梅干菜扣肉", "她只说「酱油看着放」，我试了两回，都偏咸。", 1, "family_cooking"),
            _open("把阳台那盆柠檬养到结果", "开过四朵花，全掉了。", 1),
            _open("游泳学会换气", "现在能憋一口气游十来米，然后站起来。", 0, "learn_swim"),
            _open("去成都看大学室友", "她搬了两次家，我都只在视频里参观过。", 2, "old_friend", planned=1),
            _done("独立做完一本书，从选题到下印厂", "拿到样书那天先闻了闻，油墨味很重。", 4, 4, "09-17"),
            _done("把驾照考下来", "科目二考了三次，第三次教练比我还紧张。", 5, 4, "06-22"),
            _done("跑完一次十公里", "西湖边，1 小时 14 分，最后两公里是走走跑跑的。", 3, 3, "11-05"),
            _done("给外婆录一段她讲年轻时候的事", "录了四十分钟，有一半在说邻居家的鸡。", 2, 2, "02-03"),
            _done("连续三个月自己带午饭", "番茄炒蛋出现了二十六次。", 1, 1, "08-30"),
        ],
    },
    {
        "id": 2, "name": "周屿", "city": "宁波", "hue": 28,
        "bio": "虚构人物。修船厂的电工，周末爱往山里跑，话不多。",
        "items": [
            _open("带我爸上四明山看日出", "他嘴上说有什么好看的，转头问我要不要带保温壶。", 3, "sunrise_hike"),
            _open("把旧摩托修到能上路", "差一个化油器，跑了三家店没配上。", 1),
            _done("一个人走完一段海岸线", "两天，三十八公里，脚后跟磨了俩泡。", 3, 3, "10-04"),
            _done("教会我妈用手机挂号", "写了张纸贴冰箱上，六步。", 1, 1, "05-12"),
        ],
        "profile": ("sunrise_hike", "companionship", "想陪家里人上去坐一会儿，看不看得到太阳都行。走得慢，不赶。"),
        "consent": {
            "topics": ["companionship", "freedom", "courage"],
            "tone": {
                "openers": ["嗯，", "行，"],
                "particles": ["啊", "哈"],
                "closers": ["不急。", "慢慢来。"],
                "sentence": "short",
                "summary": ["句子短，一次只说一件事", "常用「嗯」「行」开头", "爱说「不急」「慢慢来」"],
            },
        },
    },
    {
        "id": 3, "name": "沈禾", "city": "绍兴", "hue": 96,
        "bio": "虚构人物。小学科学老师，办公桌上养着一缸水蚤。",
        "items": [
            _open("和妹妹去会稽山等一次日出", "闹钟定了三点四十，两个人都按掉了。", 2, "sunrise_hike"),
            _open("把教室后面的种子墙做完", "还差豆科那一排。", 1),
            _done("带全班看一次月食", "云来了又走，最后十分钟全操场都在叫。", 4, 4, "11-08"),
            _done("学会骑自行车", "二十九岁学会的，妹妹在后面扶着，早就松手了没告诉我。", 3, 2, "04-16"),
        ],
        "profile": ("sunrise_hike", "companionship", "找个能一起早起的人！我负责带姜茶和指认星星，你负责别让我睡回去。"),
    },
    {
        "id": 4, "name": "陈默", "city": "黄山", "hue": 214,
        "bio": "虚构人物。民宿前台，看过很多客人出发，自己很少出发。",
        "items": [
            _open("夜爬一次，自己走到光明顶等日出", "怕黑，走到第一个岔路口就折回来了。", 3, "sunrise_hike"),
            _open("当着二十个人讲完一段话", "上次讲到一半，把稿子折起来说谢谢大家。", 2),
            _done("拔掉拖了三年的智齿", "只疼了一下午，白怕了三年。", 3, 1, "03-21"),
        ],
        "profile": ("sunrise_hike", "courage", "我怕黑，所以想自己走一次夜路上山。不用陪，说声加油就行。"),
    },
    {
        "id": 5, "name": "许知夏", "city": "南京", "hue": 338,
        "bio": "虚构人物。白天做字幕翻译，晚上写没人催的小说。",
        "items": [
            _open("写完那篇关于旧电影院的小说", "结尾写了四个版本，每一个都像在替别人告别。", 3, "write_story"),
            _open("在读书会上念一段自己写的东西", "报了名，轮到我的前一位时去了洗手间。", 2),
            _done("翻完一整部没有台本的纪录片", "有一句方言听了六十多遍，最后是楼下修鞋的师傅听懂的。", 2, 2, "07-19"),
            _done("给十年后的自己写一封信", "写了三页，封口之后又拆开改了一个错字。", 5, 5, "12-31"),
        ],
        "profile": ("write_story", "expression", "手里有一篇总也收不了尾的小说，想找一个同样卡在半路的人，互相读一读，不打分，也不催稿。"),
        "consent": {
            "topics": ["expression", "being_seen", "peace", "growth"],
            "tone": {
                "openers": ["我想了想，", "怎么说呢，"],
                "particles": ["呢", "呀"],
                "closers": ["你愿意的话，可以再多说一点。", "不用现在就想清楚，先放在这里也好。"],
                "sentence": "long",
                "summary": ["句子偏长，喜欢把前因后果说完", "常用「我想了想」「怎么说呢」开头", "结尾会留一点余地，请对方接着说"],
            },
        },
    },
    {
        "id": 6, "name": "顾遥", "city": "昆明", "hue": 262,
        "bio": "虚构人物。自由插画师，行李箱常年摊在地上。",
        "items": [
            _open("一个人坐绿皮车去一趟喀什", "票看了七次，每次都有新的活儿进来。", 3, "solo_trip"),
            _open("画完一本只画窗户的速写本", "还剩十一页。", 1),
            _done("关掉工作消息过完一个周末", "第一个小时摸了十九次手机。", 2, 2, "06-11"),
            _done("在大理住满一个月", "学会了生火，没学会早睡。", 4, 4, "03-28"),
        ],
        "profile": ("solo_trip", "freedom", "各走各的，偶尔交换一张车窗外的照片。不约时间，不报行程。"),
        "consent_revoked": True,
    },
    {
        "id": 7, "name": "唐一苇", "city": "苏州", "hue": 152,
        "bio": "虚构人物。社区医院药剂师，家里有一把没人弹的琵琶。",
        "items": [
            _open("和奶奶合奏一次《茉莉花》", "她弹琵琶，我吹口琴，目前能一起撑过前四句。", 3, "learn_instrument"),
            _open("把药房窗口那句「下一位」说得温和一点", "便利贴贴在屏幕边上了。", 1),
            _done("把家里的老照片扫描归档", "六百一十三张，有四张谁也认不出是谁。", 2, 2, "02-10"),
        ],
        "profile": ("learn_instrument", "companionship", "口琴初学，会四句半。想和家里人一起合一首曲子，欢迎同样跑调的朋友。"),
    },
    {
        "id": 8, "name": "江念", "city": "台州", "hue": 44,
        "bio": "虚构人物。海鲜市场的会计，凌晨四点比谁都清醒。",
        "items": [
            _open("和爱人去括苍山看日出", "每天都起得比太阳早，就是没一起看过。", 2, "sunrise_hike"),
            _done("把店里的账从本子搬进电脑", "搬了两个月，顺手找出一笔多付的冰块钱。", 1, 1, "09-02"),
        ],
        # 本人关闭了匹配，所以不应出现在任何人的结果里。
        "profile": ("sunrise_hike", "companionship", "先不找了，等忙完这阵再说。"),
        "profile_active": False,
    },
    {
        "id": 9, "name": "何川", "city": "重庆", "hue": 8,
        "bio": "虚构人物。桥梁检测员，在高处干活，却不敢往下看。",
        "items": [
            _open("跳一次伞", "定金交过一回，天气不好取消了，说实话松了口气。", 3, "first_skydive"),
            _done("在检测吊篮里拍一张不闭眼的照片", "拍了九张，第九张睁着一只。", 2, 2, "10-23"),
        ],
        "profile": ("first_skydive", "courage", "天天在桥上，还是恐高。想跳一次看看自己到底怕的是啥子。"),
    },
    {
        "id": 10, "name": "苏棠", "city": "广州", "hue": 310,
        "bio": "虚构人物。面包店学徒，会做可颂，不会做家里的菜。",
        "items": [
            _open("学会做爷爷那道酿豆腐", "馅总从底下漏出来，已经吃了两周碎豆腐。", 2, "family_cooking"),
            _done("做出一炉层次分明的可颂", "第三十一炉。师傅只点了下头，我高兴了一整天。", 1, 1, "07-07"),
        ],
        "profile": ("family_cooking", "belonging", "想学会一道过年桌上一定有的菜。你家那道是什么？可以交换做法。"),
    },
    {
        "id": 11, "name": "陆鸣", "city": "西安", "hue": 230,
        "bio": "虚构人物。钟表维修师，擅长让停了的东西再走起来。",
        "items": [
            _open("去见一次高中同桌", "当年为一件小事没再说话，他的号码我还背得出来。", 3, "old_friend"),
            _done("修好师傅留下的那只座钟", "缺的齿轮是自己锉的，每天慢四十秒，不打算再调了。", 3, 2, "12-09"),
        ],
        "profile": ("old_friend", "peace", "有位老朋友，很久没联系了。没想好第一句说什么，也想听听别人是怎么开口的。"),
    },
    {
        "id": 12, "name": "魏青禾", "city": "青岛", "hue": 170,
        "bio": "虚构人物。海洋馆讲解员，讲了六年鱼，自己不会游。",
        "items": [
            _open("学会游泳，游到五十米浮标再回来", "目前的纪录是十二米，外加一口海水。", 2, "learn_swim"),
            _done("用手语讲完一场海豹喂食", "比错了一个词，把「饿了」比成了「老了」，大家笑得很开心。", 1, 1, "06-01"),
        ],
        "profile": ("learn_swim", "growth", "每周去两次泳池，记进步也记呛水。找个水平差不多的，互相报个数。"),
    },
]


def seed(conn: sqlite3.Connection) -> None:
    """写入全部演示数据。要求已建表且为空；不 commit。"""
    if not db.is_empty(conn):
        raise RuntimeError("数据库里已经有数据，请用 reset_and_seed()。")
    year = clock.current_year()
    for person in PEOPLE:
        _insert_person(conn, person, year)


def reset_and_seed(conn: sqlite3.Connection) -> None:
    db.reset_db(conn)
    seed(conn)
    hooks.emit("demo_reset", conn)


def _insert_person(conn: sqlite3.Connection, person: dict, year: int) -> None:
    user_id = person["id"]
    conn.execute(
        "INSERT INTO users (id, display_name, city, bio, avatar_hue, is_me, is_fictional) VALUES (?, ?, ?, ?, ?, ?, 1)",
        (user_id, person["name"], person["city"], person["bio"], person["hue"], int(person.get("is_me", False))),
    )
    for item in person["items"]:
        target_year = year - item["planned"]
        finished = item["finished"]
        conn.execute(
            """INSERT INTO items (user_id, title, note, status, regret_level, target_year, activity_key, completed_on, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                user_id, item["title"], item["note"],
                "open" if finished is None else "done",
                item["regret"], target_year, item["activity"],
                None if finished is None else f"{year - finished}-{item['day']}",
                f"{target_year - 1}-12-28T12:00:00.000+00:00",
            ),
        )
    if "profile" in person:
        activity, need, share_note = person["profile"]
        # exploration_id 留空：其他人的探索过程不在演示数据里，也不该被任何人看到。
        conn.execute(
            """INSERT INTO match_profiles (user_id, exploration_id, activity_key, need_key, share_note, active, created_at)
               VALUES (?, NULL, ?, ?, ?, ?, ?)""",
            (user_id, activity, need, share_note, int(person.get("profile_active", True)), f"{year - 1}-12-30T12:00:00.000+00:00"),
        )
    granted_at = f"{year - 1}-11-08T12:00:00.000+00:00"
    if "consent" in person:
        consent = person["consent"]
        _insert_consent(conn, user_id, "granted", consent["topics"], consent["tone"], granted_at, None)
    elif person.get("consent_revoked"):
        _insert_consent(conn, user_id, "revoked", [], {}, granted_at, f"{year - 1}-12-02T12:00:00.000+00:00")


def _insert_consent(conn, user_id, status, topics, tone, granted_at, revoked_at) -> None:
    conn.execute(
        """INSERT INTO persona_consents (user_id, status, audience, allowed_topics_json, tone_json, granted_at, revoked_at)
           VALUES (?, ?, 'connections', ?, ?, ?, ?)""",
        (user_id, status, json.dumps(topics), json.dumps(tone, ensure_ascii=False), granted_at, revoked_at),
    )
