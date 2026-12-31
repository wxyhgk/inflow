"""惊喜：包好一份，两边都不知道是什么；各自拆开，看到同一件小物，和它是用哪两件事做的。"""

from playwright.sync_api import expect

from scenes.bonds import LIN, ZHOU, write
from scenes.people import arrive, join


def together(kit, a, b, name):
    """用接口让 a 和 b 在一起，返回那个家的编号。name 是 b 的名字。"""
    ask = lambda person, path, data: person.page.request.post(f"{kit.base}/api{path}", data=data).json()
    people = a.page.request.get(f"{kit.base}/api/nearby").json()["people"]
    other = next(p["user"]["id"] for p in people if p["user"]["display_name"] == name)
    ask(a, f"/nearby/{other}/hello", {"message": ""})
    hello = b.page.request.get(f"{kit.base}/api/connections").json()["connections"][0]
    ask(b, f"/connections/{hello['id']}/respond", {"accept": True})
    bond = ask(a, "/bonds", {"kind": "couple", "people": [other]})
    ask(b, f"/bonds/{bond['id']}/answer", {"accept": True})
    return bond["id"]


def run(kit):
    def shot(person, name):
        person.count = kit.count
        person.shot(name)
        kit.count = person.count

    lin, zhou = arrive(kit), arrive(kit)
    for person, name, titles in [(lin, "小林", LIN), (zhou, "阿舟", ZHOU)]:
        join(person, name)
        write(kit, person, titles)
    home = f"/bonds/{together(kit, lin, zhou, '阿舟')}"

    lin.goto(home)
    block = lin.page.locator(".surprises")
    expect(block).to_contain_text("由算法生成，没有接商家")
    lin.click("准备一份惊喜")
    expect(block).to_contain_text("我准备的一份惊喜")
    expect(block.get_by_role("button", name="准备一份惊喜")).to_have_count(0)  # 上一份还包着
    block.scroll_into_view_if_needed()
    shot(lin, "惊喜-包好了")

    # 对方正在别的页面，弹出一条；两边都不知道里面是什么
    island = zhou.page.locator(".ui-island", has_text="准备了一份惊喜")
    island.get_by_role("button", name="看看").click()
    theirs = zhou.page.locator(".surprises li").first
    expect(theirs).to_contain_text("小林 准备的一份惊喜")
    for person in (lin, zhou):
        found = person.page.request.get(f"{kit.base}/api{home}/surprises").json()["surprises"]
        assert [s["inside"] for s in found] == [None]

    theirs.scroll_into_view_if_needed()
    theirs.get_by_role("button", name="拆开").click()
    zhou.page.wait_for_timeout(750)
    zhou.page.screenshot(path=kit.out / "拆开的一瞬.png")
    expect(theirs).to_contain_text("它是用")
    shot(zhou, "惊喜-拆开了")
    expect(block).to_contain_text("阿舟 拆开过了")
    expect(block).not_to_contain_text("它是用")  # 自己没拆，就还不知道

    mine = block.locator("li").first
    mine.get_by_role("button", name="拆开").click()
    expect(mine).to_contain_text("它是用")
    assert mine.get_by_role("heading").inner_text() == theirs.get_by_role("heading").inner_text()

    # 多准备几份，从前的排在下面
    for _ in range(4):
        made = lin.page.request.post(f"{kit.base}/api{home}/surprises").json()
        for person in (lin, zhou):
            assert person.page.request.post(f"{kit.base}/api{home}/surprises/{made['id']}/open").ok
    expect(block.locator("li")).to_have_count(5)
    lin.page.wait_for_timeout(1000)
    block.locator("ul").scroll_into_view_if_needed()
    lin.page.mouse.wheel(0, 500)
    shot(lin, "惊喜-一排小物")

    # 减少动态效果：没有过程，直接是结果，而且不动
    lin.page.request.post(f"{kit.base}/api{home}/surprises")
    zhou.page.emulate_media(reduced_motion="reduce")
    zhou.page.reload()
    newest = zhou.page.locator(".surprises li").first
    newest.get_by_role("button", name="拆开").click()
    expect(newest).to_contain_text("它是用")
    zhou.page.wait_for_timeout(600)
    toy = newest.locator("canvas")
    first = toy.evaluate("c => c.toDataURL()")
    zhou.page.wait_for_timeout(800)
    assert toy.evaluate("c => c.toDataURL()") == first

    assert not kit.problems, kit.problems
    for person in (lin, zhou):
        person.page.context.close()
