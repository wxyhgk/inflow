"""本人开启匹配，看见在意同一件事的人。"""

from playwright.sync_api import expect


def prepare(kit):
    kit.explored()


def run(kit):
    page = kit.page
    kit.goto(f"/match/{kit.item()['exploration']['id']}")
    page.get_by_label("写一句愿意让对方看到的话").fill("想找人一起，慢慢走上去等天亮。")
    kit.shot("匹配-本人开启")
    kit.click("开启匹配")
    rows = page.locator(".match-row")
    expect(rows).to_have_count(2)
    expect(rows.nth(0)).to_contain_text("周屿")
    expect(rows.nth(1)).to_contain_text("沈禾")
    heading = page.get_by_role("heading", name="你的遗憾，有人看见。")
    expect(heading).to_be_visible()
    heading.scroll_into_view_if_needed()
    kit.shot("匹配-结果")
