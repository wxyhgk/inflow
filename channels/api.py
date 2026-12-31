"""LifeList 的 HTTP 接口。每个聊天用户用自己的令牌，彼此看不到内容。"""

import httpx

HEADER = "X-LifeList-Person"
OWNER = "owner"  # 这台电脑的主人没有令牌：本机发来、不带令牌的请求就算他的


class Refused(Exception):
    """后端说明了原因的拒绝；message 可以原样给用户看。"""

    def __init__(self, code: str, message: str):
        super().__init__(code)
        self.code, self.message = code, message


class Unavailable(Exception):
    """后端没开、超时或出错。"""


class LifeList:
    def __init__(self, base: str):
        self.http = httpx.AsyncClient(base_url=base, timeout=20, trust_env=False)

    async def _call(self, method: str, path: str, token: str | None = None, body: dict | None = None, timeout: float = 20):
        headers = {HEADER: token} if token and token != OWNER else None
        try:
            r = await self.http.request(method, "/api" + path, json=body, headers=headers, timeout=timeout)
            answer = r.json() if r.content else None
        except (httpx.HTTPError, ValueError) as error:
            raise Unavailable(type(error).__name__) from None
        if r.is_success:
            return answer
        detail = answer.get("detail") if isinstance(answer, dict) else None
        if isinstance(detail, dict) and "code" in detail:
            raise Refused(detail["code"], detail["message"])
        raise Unavailable(f"HTTP {r.status_code}")

    async def notice(self) -> str:
        return (await self._call("GET", "/join"))["notice"]

    async def join(self, name: str) -> str:
        # 加入时后端会种 cookie；客户端由所有人共用，留着会串人
        token = (await self._call("POST", "/join", body={"name": name}))["token"]
        self.http.cookies.clear()
        return token

    async def leave(self, token: str) -> None:
        await self._call("DELETE", "/me", token)

    async def nearby(self, token: str) -> int:
        return len((await self._call("GET", "/nearby", token))["people"])

    async def rename(self, token: str, name: str) -> str:
        return (await self._call("PATCH", "/me", token, {"name": name}))["display_name"]

    async def link(self, token: str) -> str | None:
        """他自己的链接，哪台设备打开都是他；电脑没对 Wi-Fi 开放就没有。"""
        return (await self._call("GET", "/mylink", token))["url"]

    async def add(self, token: str, title: str, status: str) -> str:
        return (await self._call("POST", "/items", token, {"title": title, "status": status}))["title"]

    async def name(self, token: str) -> str:
        return (await self._call("GET", "/me", token))["display_name"]

    async def pick(self, token: str, lines: list[str]) -> list[dict]:
        """从他自己说的话里挑出事情：[{title, status}]。由后端用本机模型做，不保存。"""
        return (await self._call("POST", "/picks", token, {"lines": lines}, timeout=150))["things"]

    async def thinks(self) -> bool:
        """后端接没接 Claude。"""
        try:
            return (await self._call("GET", "/reply"))["ready"]
        except (Refused, Unavailable):
            return False

    async def think(self, token: str, said: list[dict]) -> dict | None:
        """听懂最后一句：{support, items, name, do, say}。没接 Claude 或这次没读出来就是 None，改用关键词。"""
        try:
            return await self._call("POST", "/reply", token, {"said": said}, timeout=25)
        except Refused as refused:
            if refused.code == "join_first":
                raise
            return None
        except Unavailable:
            return None

    async def support_notice(self, token: str, text: str) -> str | None:
        """只查这句话是不是在求助。

        后端没有单独的查询接口，但记事时先查求助、再查标题：故意不给标题，就一定不会记下来。
        """
        try:
            await self._call("POST", "/items", token, {"title": "", "note": text})
        except Refused as refused:
            if refused.code == "support_notice":
                return refused.message
            if refused.code in ("text_required", "text_too_long"):
                return None
            raise
        raise Unavailable("没有标题也记下了")

    async def close(self) -> None:
        await self.http.aclose()
