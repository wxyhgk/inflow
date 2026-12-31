"""清单，和一句话入口。"""

from playwright.sync_api import expect

from kit import TITLE


def run(kit):
    page = kit.page
    kit.goto("/list")
    expect(kit.title).to_have_text(TITLE)
    kit.shot("清单")

    page.get_by_role("button", name=f"编辑「{TITLE}」").first.click()
    page.get_by_role("combobox", name="想在哪一年做").click()
    expect(page.get_by_role("option", name="今年")).to_be_visible()
    kit.shot("清单-编辑")
    page.keyboard.press("Escape")
    kit.click("取消", exact=True)

    page.get_by_label("想说什么").fill("最近总想有人陪着我")
    page.get_by_role("button", name="说", exact=True).click()
    expect(page.locator(".say-reply")).to_contain_text("陪伴")
    kit.shot("一句话入口")
