"""回来时轻轻问一次：一天最多一件；可以说还没、放下，或者做了。"""

from playwright.sync_api import expect

from kit import PICKED


def run(kit):
    context = kit.page.context.browser.new_context(viewport=kit.page.viewport_size, locale="zh-CN")
    page = context.new_page()
    page.add_init_script(PICKED)
    page.set_default_timeout(8000)
    page.on("pageerror", lambda e: kit.problems.append(f"脚本错误：{e}"))
    ask = page.get_by_role("region", name="问一句")
    words = page.locator(".tree-words p").first

    def press(name):
        ask.get_by_role("button", name=name, exact=True).click()

    def tomorrow():
        page.evaluate("localStorage.removeItem('lifelist-asked')")
        page.reload()
        expect(ask).to_contain_text("后来去做了吗？")

    def open_items():
        return {i["title"] for i in kit.api("GET", "/items?status=open")["items"]}

    page.goto(f"{kit.base}/#/tree")
    expect(ask).to_have_count(1)
    expect(ask).to_contain_text("后来去做了吗？")
    kit.count += 1
    page.wait_for_timeout(1800)
    page.screenshot(path=kit.out / f"{kit.count:02}-问一句.png")
    press("还没")
    expect(ask).to_have_count(0)
    page.reload()
    expect(words).to_be_visible()
    page.wait_for_timeout(800)
    expect(ask).to_have_count(0)  # 当天不再问

    tomorrow()
    before = open_items()
    press("不做了")
    sure = page.get_by_role("alertdialog")
    expect(sure).to_contain_text("找不回来")
    sure.get_by_role("button", name="取消").click()
    assert open_items() == before
    press("不做了")
    sure.get_by_role("button", name="放下", exact=True).click()
    expect(ask).to_have_count(0)
    left = open_items()
    assert len(left) == len(before) - 1 and left < before

    tomorrow()
    press("做了")
    leave = page.get_by_role("button", name="好了")
    expect(leave).to_be_visible(timeout=40000)
    assert len(open_items()) == len(left) - 1
    kit.count += 1
    page.wait_for_timeout(800)
    page.screenshot(path=kit.out / f"{kit.count:02}-做了.png")
    leave.click()
    expect(page.locator(".app-header")).to_be_hidden()
    context.close()
