"""一句话：写下遗憾、点开一件事、记完一件事时浮出来；没有贴切的就什么也没有。"""

from playwright.sync_api import expect

HOPE = "希望再见到小鸟"  # 外国诗，带原文
BIKE = "学会骑自行车"  # 查不到出处的一句
LOSS = "癌症复查那天"  # 沉重的事，不说漂亮话


def prepare(kit):
    kit.done(HOPE, BIKE, LOSS)


def run(kit):
    page = kit.page
    kit.goto("/tree")
    dialog = page.get_by_role("dialog").filter(has=page.locator(".memory-view"))
    quote = dialog.locator(".quotes")

    def open_(title):
        lamp = kit.lamps.filter(has_text=title)
        lamp.focus()
        with page.expect_response(lambda r: r.url.partition("?")[0].endswith("/quote")) as got:
            page.keyboard.press("Enter")
        expect(dialog.get_by_role("heading", name=title)).to_be_visible()
        return got.value.json()["quote"]

    def close():
        page.keyboard.press("Escape")
        expect(dialog).to_have_count(0)

    first = open_(HOPE)
    assert first["origin"] and first["verified"]
    expect(quote).to_contain_text(first["text"])
    expect(quote).to_contain_text(first["author"])
    expect(quote.locator("details p")).to_be_hidden()
    kit.shot("点开一件事")
    quote.get_by_text("原文", exact=True).click()
    expect(quote.locator("details p")).to_be_visible()
    kit.shot("看原文")
    quote.get_by_role("button", name="换一句").click()
    expect(quote.locator("blockquote")).not_to_have_text(first["text"])
    expect(quote.locator("blockquote")).to_have_count(1)
    # 一直换到没有别的，按钮自己不见，最后一句留着
    for _ in range(60):
        more = quote.get_by_role("button", name="换一句")
        if not more.count():
            break
        with page.expect_response(lambda r: "/quote?" in r.url):
            more.click()
        page.wait_for_timeout(50)
    expect(quote.get_by_role("button", name="换一句")).to_have_count(0)
    expect(quote.locator("blockquote")).to_be_visible()
    close()

    assert open_(BIKE)["verified"] is False
    expect(quote).to_contain_text("网传")
    kit.shot("网传")
    close()

    # 没有就是没有：不留空位，也不解释
    assert open_(LOSS) is None
    page.wait_for_timeout(300)
    expect(quote).to_have_count(0)
    kit.shot("没有贴切的句子")
    close()

    # 写下一件遗憾
    kit.goto("/list")
    kit.click("添一件事")
    page.get_by_label("想做的事").fill("错过了外婆的生日")
    page.get_by_role("radio", name="很遗憾").click()
    kit.click("写进清单")
    added = page.locator(".list-section .quotes")
    expect(added.locator("blockquote")).to_be_visible()
    added.scroll_into_view_if_needed()
    kit.shot("写下一件遗憾")
    # 普通的一件事不配句子
    kit.click("添一件事")
    expect(added).to_have_count(0)
    page.get_by_label("想做的事").fill("第一次一个人爬上了山顶")
    kit.click("写进清单")
    expect(page.locator(".list-row-title", has_text="第一次一个人爬上了山顶")).to_be_visible()
    expect(added).to_have_count(0)

    # 记完一件事：有诗句用诗句，没有时还是原来那句
    status = page.locator(".tree-status")
    kit.goto("/tree")
    expect(kit.lamps.first).to_be_attached()
    page.wait_for_timeout(1500)
    kit.done("一个人去海边看了日落")
    expect(status.locator("blockquote")).to_be_visible(timeout=40000)
    expect(status.get_by_role("button")).to_have_count(0)
    kit.shot("记完一件事")
    kit.done("确诊以后去散了步")
    expect(status).to_contain_text("「确诊以后去散了步」盖在岛上了", timeout=40000)
    expect(status.locator(".quotes")).to_have_count(0)
