"""现场的人常做的两件事。"""


def add(browser, title, done=False):
    item = browser.post("/api/items", json={"title": title}).json()
    if done:
        assert browser.patch(f"/api/items/{item['id']}", json={"status": "done"}).status_code == 200
    return item["id"]


def connect(a, b):
    link = a.post(f"/api/nearby/{b.id}/hello", json={"message": "你好"}).json()["id"]
    assert b.post(f"/api/connections/{link}/respond", json={"accept": True}).json()["status"] == "accepted"
    return link
