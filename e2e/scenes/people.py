"""现场的两个人：各自写个名字进来，互相看见，打招呼、答应、写信、深度链接，最后离开。

本机没有 cookie 时算主人，所以每个人先带一个失效的 cookie，和局域网里的新来者一样会看到加入页。
"""

from playwright.sync_api import expect

from kit import Kit, PICKED

FAKE = ["演示对方", "模拟对方", "预先写好", "虚构", "模拟回答", "模拟回信"]


def arrive(kit):
    context = kit.page.context.browser.new_context(viewport=kit.page.viewport_size, locale="zh-CN")
    context.add_cookies([{"name": "lifelist_person", "value": "expired", "url": kit.base}])
    page = context.new_page()
    page.add_init_script(PICKED)
    page.set_default_timeout(8000)
    page.on("pageerror", lambda e: kit.problems.append(f"脚本错误：{e}"))
    # 加入之前的 401 是预期的
    page.on("console", lambda m: kit.problems.append(f"控制台：{m.text}") if m.type == "error" and "status of 401" not in m.text else None)
    page.on("request", lambda r: None if r.url.startswith((kit.base, "data:")) else kit.problems.append(f"外部请求：{r.url}"))
    page.goto(kit.base)
    return Kit(page, kit.base, kit.http, kit.out, kit.problems)


def join(person, name):
    expect(person.title).to_have_text("怎么称呼你？")
    expect(person.page.get_by_text("随时可以离开并删掉全部内容")).to_be_visible()
    person.page.get_by_label("你的名字").fill(name)
    person.click("进来")
    expect(person.page.locator(".tree-press")).to_be_visible()


def no_fakes(person):
    text = person.page.locator(".conn-page").inner_text()
    assert not [word for word in FAKE if word in text], text


def run(kit):
    def shot(person, name):
        person.count = kit.count
        person.shot(name)
        kit.count = person.count

    lin, zhou = arrive(kit), arrive(kit)
    shot(lin, "现场-加入")
    join(lin, "小林")
    expect(lin.page.get_by_role("button", name="身边有")).to_have_count(0)  # 没有别人时不占地方
    join(zhou, "阿舟")
    for person in (lin, zhou):  # 两个人惦记着同一件事
        made = person.page.request.post(f"{kit.base}/api/items", data={"title": "学会游泳"})
        assert made.ok, made.text()
    lin.page.reload()

    lin.click("身边有 1 个人")
    nearby = lin.page.get_by_role("dialog", name="身边的人")
    expect(nearby).to_contain_text("阿舟")
    expect(nearby).not_to_contain_text("今年做了")
    expect(nearby).to_contain_text("这里有 1 个人和你惦记着同一件事")
    shot(lin, "现场-身边的人")
    lin.click("和 阿舟 打招呼")
    nearby.get_by_label("想对 阿舟 说的话").fill("你也想学游泳吗？")
    nearby.get_by_role("button", name="发出").click()

    island = zhou.page.locator(".ui-island")
    expect(island).to_contain_text("小林 和你打招呼")
    shot(zhou, "现场-有人打招呼")
    nearby.get_by_role("link", name="等待回应").click()
    expect(lin.page.get_by_role("heading", name="等 阿舟 回应")).to_be_visible()
    no_fakes(lin)

    island.get_by_role("button", name="看看").click()
    expect(zhou.page.get_by_role("button", name="先不了")).to_be_visible()
    no_fakes(zhou)
    shot(zhou, "现场-等我回应")
    zhou.click("答应")

    # 每个人写的，对方页面自己出现
    for writer, reader, words in [(lin, zhou, "周六下午一起去？"), (zhou, lin, "好，我带浮板。")]:
        letter = writer.page.get_by_label("写给")
        letter.fill(words)
        letter.press("Enter")
        expect(reader.page.locator(".ui-chat-line", has_text=words)).to_be_visible()
    expect(lin.page.locator(".ui-chat-line")).to_have_count(2)
    no_fakes(lin)
    shot(lin, "现场-写信")

    lin.click("邀请 阿舟")
    zhou.click("答应")
    for n in (1, 2, 3):
        lin.page.locator(".conn-form textarea").fill(f"小林的第 {n} 层")
        lin.click("写好了")
        expect(lin.page.get_by_text("等对方答完这一层")).to_be_visible()
        expect(zhou.page.get_by_text(f"小林的第 {n} 层")).to_have_count(0)
        if n == 1:
            lin.page.get_by_text("等对方答完这一层").scroll_into_view_if_needed()
            shot(lin, "现场-等对方答完")
        zhou.page.locator(".conn-form textarea").fill(f"阿舟的第 {n} 层")
        zhou.click("写好了")
        expect(zhou.page.get_by_text(f"小林的第 {n} 层")).to_be_visible()
        expect(lin.page.get_by_text(f"阿舟的第 {n} 层")).to_be_visible()
    zhou.page.locator(".conn-together textarea").fill("周六先去浅水区。")
    zhou.click("写下来")
    expect(lin.page.locator(".conn-first-step")).to_have_text("周六先去浅水区。")
    no_fakes(lin)
    no_fakes(zhou)

    zhou.goto("/about")
    expect(zhou.page.get_by_role("button", name="恢复演示数据")).to_have_count(0)
    zhou.click("离开并删掉我的全部内容")
    shot(zhou, "现场-离开")
    assert not kit.problems, kit.problems
    zhou.confirm("离开并删掉")
    expect(lin.page.get_by_text("这条连接已经不在了")).to_be_visible()  # 小林正开着这一页
    expect(zhou.page.get_by_text("你的内容都删掉了")).to_be_visible()
    # 本机没有 cookie 就是主人
    zhou.goto("/about")
    expect(zhou.page.get_by_role("button", name="恢复演示数据")).to_be_visible()
    lin.goto("/connections")
    expect(lin.page.get_by_text("还没有连接")).to_be_visible()
    kit.problems[:] = [p for p in kit.problems if "status of 404" not in p]  # 上面那一页读不到了，是预期的
    for person in (lin, zhou):
        person.page.context.close()
