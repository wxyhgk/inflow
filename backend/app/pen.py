"""一支画笔：用 macOS 自带的 CoreGraphics 和 CoreText 画形状和中文，不需要另装画图库。

字体只在运行时向系统要，不拷进项目。不在 macOS 上时 available() 为假，用的人自己决定怎么办。
坐标从左上角开始，往右往下变大，单位是像素。
"""

import ctypes as c
import sys
from ctypes.util import find_library
from functools import cache

FONTS = ("STYuanti-SC-Bold", "PingFangSC-Semibold", "HiraginoSansGB-W6")  # 先要圆体，没有就用苹方
UTF8 = 0x08000100
RGBA = 1  # kCGImageAlphaPremultipliedLast

Ref, Num, Int = c.c_void_p, c.c_double, c.c_long


class _Point(c.Structure):
    _fields_ = [("x", Num), ("y", Num)]


class _Rect(c.Structure):
    _fields_ = [("x", Num), ("y", Num), ("w", Num), ("h", Num)]


class _Range(c.Structure):
    _fields_ = [("at", Int), ("size", Int)]


class _Matrix(c.Structure):
    _fields_ = [(k, Num) for k in ("a", "b", "c", "d", "x", "y")]


# 名字: (返回, 参数…)。写全类型，ctypes 才不会把指针截断。
_CF = {
    "CFRelease": (None, Ref),
    "CFStringCreateWithCString": (Ref, Ref, c.c_char_p, c.c_uint32),
    "CFStringGetCString": (c.c_bool, Ref, c.c_char_p, Int, c.c_uint32),
    "CFStringGetLength": (Int, Ref),
    "CFDictionaryCreate": (Ref, Ref, c.POINTER(Ref), c.POINTER(Ref), Int, Ref, Ref),
    "CFAttributedStringCreate": (Ref, Ref, Ref, Ref),
}
_CG = {
    "CGColorSpaceCreateDeviceRGB": (Ref,),
    "CGBitmapContextCreate": (Ref, Ref, c.c_size_t, c.c_size_t, c.c_size_t, c.c_size_t, Ref, c.c_uint32),
    "CGContextConcatCTM": (None, Ref, _Matrix),
    "CGContextSetTextMatrix": (None, Ref, _Matrix),
    "CGContextSetRGBFillColor": (None, Ref, Num, Num, Num, Num),
    "CGContextSetRGBStrokeColor": (None, Ref, Num, Num, Num, Num),
    "CGContextSetLineWidth": (None, Ref, Num),
    "CGContextSetLineCap": (None, Ref, c.c_int32),
    "CGContextFillRect": (None, Ref, _Rect),
    "CGContextFillEllipseInRect": (None, Ref, _Rect),
    "CGContextBeginPath": (None, Ref),
    "CGContextMoveToPoint": (None, Ref, Num, Num),
    "CGContextAddLineToPoint": (None, Ref, Num, Num),
    "CGContextAddQuadCurveToPoint": (None, Ref, Num, Num, Num, Num),
    "CGContextAddArcToPoint": (None, Ref, Num, Num, Num, Num, Num),
    "CGContextAddRect": (None, Ref, _Rect),
    "CGContextClosePath": (None, Ref),
    "CGContextFillPath": (None, Ref),
    "CGContextEOFillPath": (None, Ref),
    "CGContextStrokePath": (None, Ref),
    "CGContextSetTextPosition": (None, Ref, Num, Num),
    "CGContextFlush": (None, Ref),
}
_CT = {
    "CTFontCreateWithName": (Ref, Ref, Num, Ref),
    "CTFontCopyPostScriptName": (Ref, Ref),
    "CTLineCreateWithAttributedString": (Ref, Ref),
    "CTLineGetTypographicBounds": (Num, Ref, Ref, Ref, Ref),
    "CTLineDraw": (None, Ref, Ref),
    "CTTypesetterCreateWithAttributedString": (Ref, Ref),
    "CTTypesetterSuggestLineBreak": (Int, Ref, Int, Num),
}


@cache
def _mac():
    """三个系统库，第一次用时才打开；不是 macOS 就是 None。"""
    if sys.platform != "darwin":
        return None
    libs = []
    for name, functions in (("CoreFoundation", _CF), ("CoreGraphics", _CG), ("CoreText", _CT)):
        lib = c.CDLL(find_library(name))
        for function, (gives, *takes) in functions.items():
            getattr(lib, function).restype, getattr(lib, function).argtypes = gives, takes
        libs.append(lib)
    return libs


def available() -> bool:
    return _mac() is not None


def _string(cf, text: str) -> int:
    return cf.CFStringCreateWithCString(None, text.encode("utf-8", "ignore").replace(b"\0", b""), UTF8)


@cache
def _font_name() -> str:
    """系统没有那个字体时会悄悄换成别的，所以要回来核对一遍名字。"""
    cf, _, ct = _mac()
    for name in FONTS:
        wanted = _string(cf, name)
        font = ct.CTFontCreateWithName(wanted, 12, None)
        got = ct.CTFontCopyPostScriptName(font)
        found = c.create_string_buffer(128)
        cf.CFStringGetCString(got, found, 128, UTF8)
        for ref in (wanted, font, got):
            cf.CFRelease(ref)
        if found.value.decode() == name:
            return name
    return FONTS[-1]


class Pen:
    """with Pen(240, 320) as pen: pen.rect(...); data = pen.pixels()。离开时把系统对象都还回去。"""

    def __init__(self, width: int, height: int):
        self.width, self.height = width, height
        self.cf, self.cg, self.ct = _mac()
        self._owned: list[int] = []
        self._data = c.create_string_buffer(width * height * 4)
        space = self._own(self.cg.CGColorSpaceCreateDeviceRGB())
        self._ctx = self._own(self.cg.CGBitmapContextCreate(self._data, width, height, 8, width * 4, space, RGBA))
        self.cg.CGContextConcatCTM(self._ctx, _Matrix(1, 0, 0, -1, 0, height))  # 系统的 y 向上，翻过来
        self.cg.CGContextSetTextMatrix(self._ctx, _Matrix(1, 0, 0, -1, 0, 0))

    def _own(self, ref: int | None) -> int:
        if not ref:
            raise MemoryError("系统画图对象没有建成")
        self._owned.append(ref)
        return ref

    def __enter__(self):
        return self

    def __exit__(self, *_):
        while self._owned:
            self.cf.CFRelease(self._owned.pop())

    def pixels(self) -> bytes:
        """RGBA，从左上角开始一行一行。"""
        self.cg.CGContextFlush(self._ctx)
        return self._data.raw

    # ---- 形状 ----

    def _fill(self, color: str, alpha: float) -> None:
        self.cg.CGContextSetRGBFillColor(self._ctx, *(int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)), alpha)

    def rect(self, x, y, w, h, color: str, alpha: float = 1) -> None:
        self._fill(color, alpha)
        self.cg.CGContextFillRect(self._ctx, _Rect(x, y, w, h))

    def oval(self, cx, cy, rx, ry, color: str, alpha: float = 1) -> None:
        self._fill(color, alpha)
        self.cg.CGContextFillEllipseInRect(self._ctx, _Rect(cx - rx, cy - ry, rx * 2, ry * 2))

    def dot(self, cx, cy, r, color: str, alpha: float = 1) -> None:
        self.oval(cx, cy, r, r, color, alpha)

    def _round_path(self, x, y, w, h, r) -> None:
        cg, ctx = self.cg, self._ctx
        cg.CGContextMoveToPoint(ctx, x + r, y)
        for x1, y1, x2, y2 in ((x + w, y, x + w, y + h), (x + w, y + h, x, y + h), (x, y + h, x, y), (x, y, x + w, y)):
            cg.CGContextAddArcToPoint(ctx, x1, y1, x2, y2, r)
        cg.CGContextClosePath(ctx)

    def round(self, x, y, w, h, r, color: str, alpha: float = 1) -> None:
        self._fill(color, alpha)
        self.cg.CGContextBeginPath(self._ctx)
        self._round_path(x, y, w, h, min(r, w / 2, h / 2))
        self.cg.CGContextFillPath(self._ctx)

    def corners(self, r, color: str = "#000000") -> None:
        """把圆角外面的四个角涂掉。"""
        self._fill(color, 1)
        self.cg.CGContextBeginPath(self._ctx)
        self.cg.CGContextAddRect(self._ctx, _Rect(0, 0, self.width, self.height))
        self._round_path(0, 0, self.width, self.height, r)
        self.cg.CGContextEOFillPath(self._ctx)

    def _curve_path(self, start, curves) -> None:
        self.cg.CGContextBeginPath(self._ctx)
        self.cg.CGContextMoveToPoint(self._ctx, *start)
        for points in curves:
            draw = self.cg.CGContextAddLineToPoint if len(points) == 2 else self.cg.CGContextAddQuadCurveToPoint
            draw(self._ctx, *points)

    def shape(self, start, curves, color: str, alpha: float = 1) -> None:
        """从 start 出发，每段给 (x, y) 是直线，给 (弯向 x, 弯向 y, x, y) 是曲线。"""
        self._fill(color, alpha)
        self._curve_path(start, curves)
        self.cg.CGContextFillPath(self._ctx)

    def line(self, start, curves, width, color: str, alpha: float = 1) -> None:
        self.cg.CGContextSetRGBStrokeColor(
            self._ctx, *(int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)), alpha
        )
        self.cg.CGContextSetLineWidth(self._ctx, width)
        self.cg.CGContextSetLineCap(self._ctx, 1)
        self._curve_path(start, curves)
        self.cg.CGContextStrokePath(self._ctx)

    # ---- 文字 ----

    def _styled(self, text: str, size: float) -> int:
        name = self._own(_string(self.cf, _font_name()))
        font = self._own(self.ct.CTFontCreateWithName(name, size, None))
        true = Ref.in_dll(self.cf, "kCFBooleanTrue")
        keys = (Ref * 2)(
            Ref.in_dll(self.ct, "kCTFontAttributeName"),
            Ref.in_dll(self.ct, "kCTForegroundColorFromContextAttributeName"),
        )
        style = self._own(
            self.cf.CFDictionaryCreate(
                None, keys, (Ref * 2)(font, true), 2,
                c.addressof(c.c_char.in_dll(self.cf, "kCFTypeDictionaryKeyCallBacks")),
                c.addressof(c.c_char.in_dll(self.cf, "kCFTypeDictionaryValueCallBacks")),
            )
        )
        return self._own(self.cf.CFAttributedStringCreate(None, self._own(_string(self.cf, text)), style))

    def _line(self, text: str, size: float) -> tuple[int, float]:
        line = self._own(self.ct.CTLineCreateWithAttributedString(self._styled(text, size)))
        return line, self.ct.CTLineGetTypographicBounds(line, None, None, None)

    def width_of(self, text: str, size: float) -> float:
        return self._line(text, size)[1] if text else 0

    def text(self, text: str, x, y, size: float, color: str, align: float = 0) -> None:
        """写一行字，y 是字的正中。align：0 从 x 往右写，0.5 以 x 居中，1 写到 x 为止。"""
        if not text:
            return
        line, width = self._line(text, size)
        self._fill(color, 1)
        self.cg.CGContextSetTextPosition(self._ctx, x - width * align, y + size * 0.36)
        self.ct.CTLineDraw(line, self._ctx)

    def wrap(self, text: str, size: float, width: float) -> list[str]:
        """按系统的断行规矩分行：标点不会跑到行首。"""
        text = text.encode("utf-8", "ignore").decode().replace("\0", "")  # 和交给系统的那份一致
        units = text.encode("utf-16-le")  # 系统按 UTF-16 数字数，表情算两个
        setter = self._own(self.ct.CTTypesetterCreateWithAttributedString(self._styled(text, size)))
        lines, at = [], 0
        while at * 2 < len(units):
            size_ = max(1, self.ct.CTTypesetterSuggestLineBreak(setter, at, width))
            lines.append(units[at * 2 : (at + size_) * 2].decode("utf-16-le", "ignore").strip())
            at += size_
        return [line for line in lines if line]
