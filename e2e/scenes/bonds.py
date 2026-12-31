"""在一起和一家人：邀请、答应前写清楚、共同的家、藏起来、分开、收起来再找回。"""

from playwright.sync_api import expect

from scenes.people import arrive, join

LIN = ["第一次一个人爬上了山顶", "给外婆做了一顿饭", "学会游泳", "写完那本日记"]
ZHOU = ["和老朋友去了一趟泉州", "学会弹一首完整的吉他曲", "跑完了人生第一个十公里", "养活一盆柠檬"]


def write(kit, person, titles):
    for i, title in enumerate(titles):
        body = {"title": title, "note": "只写给自己看的话", "status": "open" if i == len(titles) - 1 else "done"}
        assert person.page.request.post(f"{kit.base}/api/items", data=body).ok


def run(kit):
    def shot(person, name):
        person.count = kit.count
        person.shot(name)
        kit.count = person.count

    lin, zhou = arrive(kit), arrive(kit)
    for person, name, titles in [(lin, "小林", LIN), (zhou, "阿舟", ZHOU)]:
        join(person, name)
        write(kit, person, titles)
    island = zhou.page.locator(".ui-island")

    # 先认识
    ids = {p["user"]["display_name"]: p["user"]["id"] for p in lin.page.request.get(f"{kit.base}/api/nearby").json()["people"]}
    assert lin.page.request.post(f"{kit.base}/api/nearby/{ids['阿舟']}/hello", data={"message": ""}).ok
    island.get_by_role("button", name="看看").click()
    zhou.click("答应")
    lin.goto("/connections")
    lin.page.get_by_role("link", name="阿舟").click()

    # 邀请在一起；答应之前写清楚，两个回答一样大
    start = lin.page.locator(".bonds-start")
    start.scroll_into_view_if_needed()
    shot(lin, "在一起-邀请")
    lin.click("情侣")
    expect(lin.title).to_have_text("我和 阿舟")
    expect(island).to_contain_text("小林 想和你在一起")
    island.get_by_role("button", name="看看").click()
    expect(zhou.title).to_have_text("小林 想和你在一起")
    terms = zhou.page.locator(".bonds-terms")
    for word in ["标题、进度和画面", "看不到备注", "逐件藏起来", "想分开"]:
        expect(terms).to_contain_text(word)
    no, yes = (zhou.page.get_by_role("button", name=name, exact=True) for name in ("先不了", "答应"))
    a, b = no.bounding_box(), yes.bounding_box()
    assert (a["width"], a["height"]) == (b["width"], b["height"]) and no.get_attribute("class") == yes.get_attribute("class")
    shot(zhou, "在一起-收到邀请")
    yes.click()

    # 共同的家：同一个画面，分得清是谁的，看不到备注
    for person, other in [(lin, "阿舟"), (zhou, "小林")]:
        expect(person.title).to_have_text(f"我和 {other}")
        expect(person.page.locator(".bonds-legend")).to_contain_text("我")
        expect(person.page.locator(".bonds-legend")).to_contain_text(other)
        expect(person.page.get_by_text("只写给自己看的话")).to_have_count(0)
    lin.page.wait_for_timeout(1500)
    shot(lin, "在一起-共同的家")

    # 藏起来一件，对方那边就没有了；再给看，又回来
    lin.page.get_by_text("我的事，哪些给看").click()
    zhou.page.get_by_text("小林 的事").click()
    theirs = zhou.page.locator(".bonds-shares").get_by_text("写完那本日记")
    expect(theirs).to_be_visible()
    lin.click("藏起来：写完那本日记")
    expect(lin.page.get_by_text("只有我看得到")).to_be_visible()
    expect(theirs).to_have_count(0)
    shot(lin, "在一起-藏起来一件")
    lin.click("给看：写完那本日记")
    expect(theirs).to_be_visible()

    # 分开：说明会留成回忆，可以把自己的都藏起来
    lin.click("分开", exact=True)
    dialog = lin.page.get_by_role("alertdialog")
    expect(dialog).to_contain_text("回忆")
    dialog.get_by_text("把我的都藏起来").click()
    shot(lin, "分开-说明")
    dialog.get_by_role("button", name="分开", exact=True).click()
    for person in (lin, zhou):
        expect(person.page.get_by_text("这里留着分开之前写下的事")).to_be_visible()
    expect(zhou.page.get_by_text("小林 的事")).to_have_count(0)
    shot(zhou, "分开-回忆")
    zhou.click("收起来", exact=True)
    expect(zhou.title).to_have_text("连接")
    expect(zhou.page.locator(".bonds-rows")).to_have_count(0)
    zhou.page.get_by_role("link", name="收起来的回忆").click()
    zhou.page.get_by_role("link", name="我和 小林").click()
    zhou.click("拿出来")
    expect(zhou.page.get_by_role("button", name="收起来", exact=True)).to_be_visible()

    # 一家人：在「身边的人」里选，起个家名；先不了，也没关系
    mu = arrive(kit)
    join(mu, "小木")
    write(kit, mu, ["去看了一次海", "学会骑自行车"])
    lin.goto("/tree")
    lin.click("身边有")
    lin.click("情侣、家人、朋友")
    nearby = lin.page.get_by_role("dialog", name="身边的人")
    for name in ("阿舟", "小木"):
        nearby.locator(".bonds-check", has_text=name).click()
    nearby.get_by_label("起个名字（选填）").fill("海边的家")
    nearby.get_by_role("button", name="家人", exact=True).scroll_into_view_if_needed()
    shot(lin, "一家人-选人")
    nearby.get_by_role("button", name="家人", exact=True).click()
    expect(lin.title).to_have_text("海边的家")
    mu.page.locator(".ui-island").get_by_role("button", name="看看").click()
    expect(mu.title).to_contain_text("「海边的家」")
    mu.click("答应", exact=True)
    expect(mu.title).to_have_text("海边的家")
    expect(lin.page.get_by_text("还在等 阿舟 回答")).to_be_visible()
    zhou.goto("/connections")
    zhou.page.get_by_role("link", name="海边的家").click()
    zhou.click("先不了")
    expect(zhou.title).to_have_text("连接")
    expect(lin.page.get_by_text("还在等 阿舟 回答")).to_have_count(0)
    lin.page.wait_for_timeout(1500)
    shot(lin, "一家人-共同的家")
    mu.click("离开这个家")
    mu.confirm("离开")
    expect(mu.page.get_by_text("这里留着分开之前写下的事")).to_be_visible()

    # 朋友：在连接里点一下就发出邀请，对方答应；地图上的桥照旧通到连接页
    lin.goto("/connections")
    lin.page.locator('a[href^="#/connections/"]', has_text="阿舟").click()
    lin.click("朋友", exact=True)
    zhou.page.locator(".ui-island").get_by_role("button", name="看看").click()
    expect(zhou.title).to_have_text("小林 想和你做朋友")
    zhou.click("答应", exact=True)
    expect(lin.title).to_have_text("我和 阿舟")
    expect(lin.page.get_by_role("button", name="离开", exact=True)).to_be_visible()
    lin.page.wait_for_timeout(1500)
    shot(lin, "朋友-共同的家")
    lin.goto("/connections")
    expect(lin.page.locator(".bonds-rows")).to_contain_text("朋友")
    lin.goto("/tree")
    shot(lin, "朋友-邻岛")

    assert not kit.problems, kit.problems
    for person in (lin, zhou, mu):
        person.page.context.close()
