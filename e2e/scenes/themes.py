"""在说明页换主题和形式，画面跟着换，再换回来。"""

import datetime

from playwright.sync_api import expect


def prepare(kit):
    kit.done("第一次一个人爬上了山顶", "和老朋友去了一趟泉州", "给外婆做了一顿饭", "学会弹一首完整的吉他曲", "跑完了人生第一个十公里")


def run(kit):
    page = kit.page
    root = page.locator("html")
    page.clock.install(time=datetime.datetime(2026, 12, 31, 10))  # 晴天跟着钟点走，定在上午

    def pick(name):
        kit.goto("/about")
        page.get_by_role("radio", name=name).click()

    kit.goto("/about")
    expect(root).to_have_attribute("data-theme", "sunny")
    night = page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--dawn')")
    pick("多巴胺")
    expect(root).to_have_attribute("data-theme", "dopamine")
    assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--dawn')") != night
    kit.shot("多巴胺-说明")
    kit.goto("/tree")
    kit.shot("多巴胺-小镇")
    kit.goto("/list")
    kit.shot("多巴胺-清单")

    pick("星图")
    kit.goto("/tree")
    expect(kit.title).to_have_text("星图")
    kit.shot("多巴胺-星图")
    page.reload()  # 选择会记住
    expect(kit.title).to_have_text("星图")
    expect(root).to_have_attribute("data-theme", "dopamine")

    pick("夜色")
    kit.goto("/tree")
    kit.shot("夜色-星图")
    expect(root).to_have_attribute("data-theme", "dusk")

    # 晴天跟着钟点走：白天和夜里各看一眼每种形式
    pick("晴天")
    for form, title in [("小树", "小树"), ("小星球", "小星球"), ("岛屿小镇", "岛屿小镇")]:
        pick(form)
        kit.goto("/tree")
        expect(kit.title).to_contain_text(title)
        kit.shot(f"晴天-{form}")
