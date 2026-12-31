"""把那件事做完，最后看说明。"""

from playwright.sync_api import expect

from kit import TITLE


def run(kit):
    page = kit.page
    kit.goto("/list")
    row = page.locator(".list-row").filter(has_text=TITLE).first
    row.get_by_role("button", name="做到了").click()
    expect(kit.title).not_to_have_text(TITLE)
    kit.shot("清单-做到了")
    kit.goto("/about")
    expect(page.get_by_text("StopWatch 硬件")).to_be_visible()
    kit.shot("说明")
