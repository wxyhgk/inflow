from fastapi import HTTPException


def api_error(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message})


def not_found(what: str = "内容") -> HTTPException:
    return api_error(404, "not_found", f"没有找到这条{what}。")
