"""怎么回话：先告知、再记录，拿不准就问，去重、限速，两个人互不相干。"""

import asyncio
import stat
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from channels.api import OWNER, Refused, Unavailable  # noqa: E402
from channels.base import Message, Stop, read_secrets, write_secrets  # noqa: E402
from channels.store import Store  # noqa: E402
from channels.talk import CALL, CALL_AGAIN, EARLIER, HELP, NOT_OPEN, OWNER_LINK, SURE, WHICH, Talk, sort  # noqa: E402

NOTICE = "内容存在现场这台电脑上。"
SUPPORT = "谢谢你愿意写下来。"


class Backend:
    """照着后端的规矩办事：每个令牌一份清单。mind 是假的 Haiku：没有就退回关键词。"""

    mind = None

    async def thinks(self):
        return self.mind is not None

    async def think(self, token, said):
        self._mine(token)
        found = self.mind(said) if self.mind else None
        return None if found is None else {"support": None, "items": [], "name": None, "do": "none", "say": "嗯。", **found}

    def __init__(self):
        self.people, self.names, self.down, self.open = {}, {}, False, True

    async def notice(self):
        if self.down:
            raise Unavailable("关着")
        return NOTICE

    async def join(self, name):
        token = f"t{len(self.names)}"
        self.people[token], self.names[token] = [], name
        return token

    def _mine(self, token):
        if self.down:
            raise Unavailable("关着")
        if token not in self.people:
            raise Refused("join_first", "先告诉大家怎么称呼你。")
        return self.people[token]

    async def leave(self, token):
        self._mine(token)
        del self.people[token]

    async def nearby(self, token):
        self._mine(token)
        return len(self.people) - 1

    async def rename(self, token, name):
        self._mine(token)
        if token == OWNER:
            raise Refused("not_a_guest", "这台电脑主人的名字不能改。")
        self.names[token] = name
        return name

    async def name(self, token):
        return self.names[token]

    async def link(self, token):
        self._mine(token)
        assert token != OWNER  # 主人的链接不进聊天
        return self.open and f"http://192.168.1.5:8000/?id=x-{token}"

    async def support_notice(self, token, text):
        self._mine(token)
        return SUPPORT if "不想活" in text else None

    async def add(self, token, title, status):
        self._mine(token).append((status, title))
        return title


@pytest.fixture
def room(tmp_path):
    return Room(tmp_path)


class Room:
    def __init__(self, folder):
        self.path = folder / "data" / "channels.db"
        self.backend, self.count = Backend(), 0
        self.talk = Talk(self.backend, Store(self.path), "fake", "终端")

    def say(self, text, person="小明", group=False, id=None):
        self.count += 1
        return asyncio.run(self.talk.answer(Message(id or f"m{self.count}", person, text, group)))

    def met(self, person="小明"):
        """来过、起过名、也拿过链接的人。"""
        self.say("你好", person)
        self.say(person, person)
        self.say("链接", person)
        return self

    def name(self, person="小明"):
        return self.backend.names[self.talk.store.token("fake", person)]

    def items(self, person="小明"):
        return self.backend.people[self.talk.store.token("fake", person)]


@pytest.mark.parametrize("text, expected", [
    ("跑完了五公里", ("done", "跑完了五公里")),
    ("今天终于学会游泳", ("done", "今天终于学会游泳")),
    ("去过一次敦煌", ("done", "去过一次敦煌")),
    ("想去看海", ("open", "去看海")),
    ("我明年想要学会弹琴", ("open", "学会弹琴")),
    ("我想想", None), ("想起一个朋友", None), ("今年没陪爸妈", None), ("好累了", None), ("今天很难过", None),
    ("太晚了", None), ("你吃过饭了吗", None), ("想吃什么", None), ("还没做完", None), ("今天天气", None),
    ("我爷爷去世了", None), ("我失业了", None), ("想他了", None),
])
def test_only_sorts_what_is_clear(text, expected):
    assert sort(text) == expected


def test_first_reply_has_the_notice_and_nothing_is_recorded_until_yes(room):
    first = room.say("跑完了五公里")
    assert first.startswith(NOTICE) and room.items() == []
    assert room.say("好").startswith("一盏灯亮了：跑完了五公里")
    assert room.items() == [("done", "跑完了五公里")]
    assert NOTICE not in room.say("想去看海")


def test_unclear_words_are_asked_about(room):
    room.met()
    assert room.say("陪妈妈看日出") == WHICH and room.items() == []
    assert room.say("做过") == "一盏灯亮了：陪妈妈看日出"
    assert room.say("陪爸爸钓鱼") == WHICH
    assert room.say("想做") == "记下了一件想做的事：陪爸爸钓鱼"
    assert room.say("做过") == HELP and len(room.items()) == 2


def test_support_comes_first_and_nothing_is_recorded(room):
    assert room.say("我不想活了") == f"{SUPPORT}\n\n{NOTICE}"
    assert room.say("好") == HELP
    assert room.say("我不想活了") == SUPPORT
    assert room.say("做过") == HELP and room.items() == []


def test_leaving_is_confirmed_once_more(room):
    room.met().say("跑完了五公里")
    assert room.say("离开") == SURE
    room.say("想去看海")
    assert room.say("确认离开") == HELP and len(room.items()) == 2
    room.say("离开")
    assert "删掉" in room.say("确认离开") and room.backend.people == {}
    assert room.say("想去看海").startswith(NOTICE)


LINK = "http://192.168.1.5:8000/?id="


def test_name_then_record_then_link_in_one_round(room):
    first = room.say("跑完了五公里")
    assert CALL in first and LINK not in first and room.items() == []
    reply = room.say("小满")
    assert reply.startswith("好，小满。\n\n一盏灯亮了：跑完了五公里\n\n") and LINK + "x-t0" in reply and "Wi-Fi" in reply
    assert room.items() == [("done", "跑完了五公里")] and room.name() == "小满"
    assert LINK not in room.say("想去看海")  # 不是每条都带
    for word in ("链接", "打开"):
        assert LINK + "x-t0" in room.say(word)


@pytest.mark.parametrize("said, name", [("小满", "小满"), ("我叫小满", "小满"), ("就叫我小满吧", "小满吧"), ("叫我 Amy", "Amy"), ("Amy W.", "Amy W"), ("🌙", "🌙")])
def test_ways_to_say_a_name(room, said, name):
    room.say("你好")
    reply = room.say(said)
    if "就回「是」" in reply:
        reply = room.say("是")
    assert reply.startswith(f"好，{name}。") and room.name() == name and room.items() == []


def test_a_thing_is_not_a_name_and_a_name_is_not_a_thing(room):
    room.say("跑完了五公里")
    reply = room.say("想学吉他")  # 没起名，又说了一件
    assert "学吉他" in reply and reply.endswith(EARLIER) and room.name().startswith("终端朋友")
    room.say("好")
    assert room.items() == [("open", "学吉他"), ("done", "跑完了五公里")]

    room.say("爬过一次泰山", "小红")
    assert "就回「是」" in room.say("今天好累", "小红")  # 像一句话，先问
    assert room.say("不是", "小红") == CALL_AGAIN and room.items("小红") == []
    assert room.say("我不想活了", "小红") == SUPPORT and room.name("小红").startswith("终端朋友")


def test_skipping_the_name(room):
    room.say("跑完了五公里")
    assert LINK in room.say("跳过") and room.name().startswith("终端朋友") and len(room.items()) == 1
    assert "小满" in room.say("叫我小满") and room.name() == "小满" and len(room.items()) == 1  # 记过也能改
    room.say("跑完了五公里", "小红")
    assert room.say("不", "小红") == "好，不记。" and room.items("小红") == []


def test_people_from_before_are_asked_once(room):
    """改版以前就在用、还是临时名字的人。"""
    token = asyncio.run(room.backend.join("终端朋友1234"))
    room.talk.store.remember("fake", "老朋友", token)
    reply = room.say("跑完了五公里", "老朋友")
    assert CALL in reply and LINK not in reply and len(room.items("老朋友")) == 1
    named = room.say("老周", "老朋友")
    assert named.startswith("好，老周。") and LINK in named and len(room.items("老朋友")) == 1
    assert CALL not in room.say("想去看海", "老朋友")


def test_no_link_in_groups_for_the_owner_or_without_the_lan(room):
    room.say("跑完了五公里", group=True)
    assert LINK not in room.say("小满", group=True) and LINK not in room.say("链接", group=True)
    room.backend.people[OWNER], room.backend.names[OWNER] = [], "林晚"
    room.talk.store.remember("fake", "主人", OWNER, linked=True)
    assert room.say("跑完了五公里", "主人") == "一盏灯亮了：跑完了五公里"
    assert room.say("链接", "主人") == OWNER_LINK and "不能改" in room.say("叫我小满", "主人")
    room.backend.open = None
    room.say("跑完了五公里", "小红")
    assert NOT_OPEN in room.say("小红", "小红")


def test_two_people_never_mix(room):
    room.met("小明").met("小红")
    room.say("陪妈妈看日出", "小明")
    assert room.say("做过", "小红") == HELP
    room.say("想去看海", "小红")
    room.say("做过", "小明")
    assert room.items("小明") == [("done", "陪妈妈看日出")] and room.items("小红") == [("open", "去看海")]
    assert room.say("附近", "小明") == "附近有 1 个人。"


def test_group_replies_do_not_repeat_the_content(room):
    room.say("你好", group=True)
    assert room.say("跑完了五公里", group=True) == "一盏灯亮了。"
    assert "看海" not in room.say("想去看海", group=True)


def test_repeated_messages_are_ignored_even_after_a_restart(room):
    room.met()
    assert room.say("跑完了五公里", id="same") and room.say("跑完了五公里", id="same") is None
    room.talk = Talk(room.backend, Store(room.path), "fake", "终端")
    assert room.say("跑完了五公里", id="same") is None and len(room.items()) == 1


def test_one_person_is_slowed_down_without_affecting_others(room):
    room.talk.most = 5
    room.met().met("小红")
    replies = [room.say("跑完了五公里") for _ in range(5)]
    assert "有点快" not in replies[1] and "有点快" in replies[2] and replies[3:] == [None, None]
    assert room.say("跑完了五公里", "小红").startswith("一盏灯")
    room.talk.window = 0
    assert room.say("跑完了五公里").startswith("一盏灯")


def test_backend_down_or_reset(room):
    room.met()
    room.backend.down = True
    assert "记不了" in room.say("跑完了五公里")
    room.backend.down = False
    room.backend.people.clear()
    assert room.say("跑完了五公里").startswith(NOTICE)


def test_files_are_private_and_do_not_hold_identities(room, tmp_path):
    room.met("openid-abc").talk.store.close()
    assert stat.S_IMODE(room.path.stat().st_mode) == 0o600
    assert stat.S_IMODE(room.path.parent.stat().st_mode) == 0o700
    assert b"openid-abc" not in room.path.read_bytes()
    assert "openid-abc" not in repr(Message("1", "openid-abc", "秘密")) and "秘密" not in repr(Message("1", "x", "秘密"))
    write_secrets(tmp_path / "x.json", {"a": 1})
    assert stat.S_IMODE((tmp_path / "x.json").stat().st_mode) == 0o600


def test_missing_secrets_say_what_to_write(tmp_path):
    with pytest.raises(Stop, match="缺少凭据文件"):
        read_secrets(tmp_path / "qq.json", {"app_id": "…"})
    (tmp_path / "qq.json").write_text('{"app_id": ""}')
    with pytest.raises(Stop, match="app_id"):
        read_secrets(tmp_path / "qq.json", {"app_id": "…"})


# ---- 有 Haiku 时：照平常说话就行 ----


def test_plain_talk_needs_no_magic_words(room):
    heard = []

    def mind(said):
        heard.append([line["text"] for line in said])
        if said[-1]["text"] == "小满":
            return {"name": "小满", "items": [{"title": "跑完五公里", "done": True}], "say": "小满，五公里真不短，记下了。"}
        return {"items": [{"title": "学吉他", "done": False}], "say": "吉他也记上了。"}

    room.backend.mind = mind
    first = room.say("跑完了五公里")
    assert first.startswith(NOTICE) and "回「" not in first and room.items() == [] and heard == []  # 看到告知之前不外发
    reply = room.say("小满")
    assert heard[0][0] == "跑完了五公里" and heard[0][-1] == "小满"
    assert reply.startswith("小满，五公里真不短") and LINK in reply and room.name() == "小满"
    assert room.say("最近老想着吉他") == "吉他也记上了。"
    assert room.items() == [("done", "跑完五公里"), ("open", "学吉他")]


def test_it_only_says_recorded_when_it_is(room):
    room.met()
    room.backend.mind = lambda said: {"items": [{"title": "跑步", "done": True}], "say": "记下了。"}

    async def broken(*_):
        raise Unavailable("关着")

    room.backend.add = broken
    assert "没记上" in room.say("跑步了") and room.items() == []


def test_leaving_still_asks_first_and_support_forgets_the_talk(room):
    room.met()
    room.backend.mind = lambda said: {"do": "leave"} if "删" in said[-1]["text"] else {"support": SUPPORT} if "难受" in said[-1]["text"] else {}
    assert room.say("把我的都删了吧") == SURE and room.backend.people
    assert room.say("算了") == "嗯。" and room.backend.people
    assert room.say("好难受") == SUPPORT and room.talk.said == {}
    room.say("都删掉")
    assert "删掉了" in room.say("确定") and room.backend.people == {}


def test_when_haiku_is_down_the_keywords_take_over(room):
    room.met()
    room.backend.mind = lambda said: None
    assert room.say("跑完了五公里") == "一盏灯亮了：跑完了五公里"
