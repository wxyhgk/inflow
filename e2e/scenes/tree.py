"""主页默认是岛屿小镇：按住说一件事，长出一栋楼；别处记下的事，画面自己会长。"""

from playwright.sync_api import expect


def grown(status):
    """记完以后的那句话：有贴切的诗句就用它，没有时说「盖在岛上了」。"""
    return status.locator(".quotes").or_(status.get_by_text("盖在岛上了"))


def run(kit):
    page = kit.page
    kit.goto("/tree")
    expect(kit.title).to_have_text("岛屿小镇")
    expect(page.locator(".tree-words")).to_contain_text("块空地")
    before = kit.lamps.count()
    kit.shot("小镇")

    press = page.get_by_role("button", name="按住说一件事").bounding_box()
    page.mouse.move(press["x"] + press["width"] / 2, press["y"] + press["height"] / 2)
    # 假麦克风只会嘀嘀响，听写和挑事的结果由这里给
    page.route("**/api/listen", lambda r: r.fulfill(json={"text": "今天终于跑完了五公里", "tone": {}, "seconds": 2}))
    page.route("**/api/live/pick", lambda r: r.fulfill(json={"support": None, "items": [{"title": "跑完五公里", "done": True}]}))
    page.mouse.down()
    page.wait_for_timeout(1500)
    kit.shot("小镇-按住说话")
    page.mouse.up()
    status = page.locator(".tree-status")
    expect(grown(status)).to_be_visible(timeout=40000)
    expect(kit.lamps).to_have_count(before + 1)
    # 记完就放人走：一句话，一个按钮，别的都收起来
    expect(page.locator(".tree-foot").get_by_role("button")).to_have_text(["好了"])
    expect(kit.title).to_be_hidden()
    kit.shot("小镇-长出一栋楼")
    kit.click("好了")
    for part in [".app-header", ".tree-foot", ".app-device", ".app-prototype"]:
        expect(page.locator(part)).to_be_hidden()
    page.wait_for_timeout(5000)
    kit.shot("小镇-只剩画面")
    kit.click("回到页面")
    expect(kit.title).to_be_visible()
    expect(page.get_by_role("button", name="按住说一件事")).to_be_visible()

    # 不经过页面，直接写进后端，和 AI 通过 MCP 记下一件事是同一条路
    kit.api("POST", "/items", {"title": "一个人去海边看了日落", "status": "done"})
    expect(page.locator(".tree")).to_have_attribute("data-playing", "true")
    expect(grown(status)).to_be_visible(timeout=40000)
    expect(page.get_by_role("button", name="好了")).to_have_count(0)  # 不是在这里记的，不用道别
    expect(kit.lamps).to_have_count(before + 2)
    kit.shot("小镇-别处记下的事")
