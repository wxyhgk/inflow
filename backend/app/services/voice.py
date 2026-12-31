"""听：录音 → 文字，和说话的样子。录音只在内存里经过，不落盘，不写日志。

transcribe() 听内容，用本机的 whisper；tone() 听声音，只算声学特征，不用模型。
"""

import io
import re
import wave
from typing import TYPE_CHECKING

from ..errors import api_error
from ..models import hear
from ..models.line import Line

if TYPE_CHECKING:
    import numpy as np

RATE = 16_000
MAX_SECONDS = 60
MAX_BYTES = RATE * 2 * MAX_SECONDS + 4096  # 文件头留一点余量

LINE = Line(at_once=1, limit=24, seconds_each=2)


def _measured(body: bytes) -> bytes:
    """边录边传时，写文件头那一刻还不知道有多长，长度会填 0 或 0xFFFFFFFF：按真正收到的算。"""
    if body[36:40] == b"data" and body[40:44] in (b"\0" * 4, b"\xff" * 4):
        size = (len(body) - 44) & ~1
        whole, sound = (36 + size).to_bytes(4, "little"), size.to_bytes(4, "little")
        return body[:4] + whole + body[8:40] + sound + body[44 : 44 + size]
    return body


def read_wav(body: bytes) -> bytes:
    body = _measured(body)
    try:
        with wave.open(io.BytesIO(body)) as w:
            if (w.getframerate(), w.getnchannels(), w.getsampwidth()) != (RATE, 1, 2):
                raise ValueError
            pcm = w.readframes(w.getnframes())
    except (wave.Error, EOFError, ValueError):
        raise api_error(415, "bad_audio", "录音要是 16 kHz、单声道、16 位的 WAV。") from None
    if not pcm:
        raise api_error(422, "empty_audio", "没有录到声音。")
    return pcm


def transcribe(pcm: bytes) -> str:
    """听不清返回空字符串。会排队并阻塞当前线程，不要在事件循环里直接调用。"""
    if hear.available() and not has_voice(pcm):
        return ""  # whisper 遇到纯噪声会凭空编出「请点赞订阅」之类的话
    with LINE.turn():
        text = hear.run(pcm).strip()
    # whisper 常给半角标点；只改汉字后面的，不动数字和英文
    return re.sub(r"(?<=[\u4e00-\u9fff])[,?!:;]", lambda m: "，？！：；"["?!:;".find(m[0]) + 1], text)


# ---- 说话的样子 ----

FRAME, HOP = 640, 160  # 40 毫秒一帧，10 毫秒一步
LOWEST, HIGHEST = 75, 400  # 人说话的基频范围（赫兹）
UNKNOWN = {"energy": None, "pitch": None, "pace": None, "pauses": None, "arousal": None}


def _scale(value: float, low: float, high: float) -> float:
    return round(float(min(1.0, max(0.0, (value - low) / (high - low)))), 2)


def _pitches(frames: "np.ndarray") -> "np.ndarray":
    """每帧的基频，用自相关求；周期性不明显的帧（气声、噪声）不算。"""
    import numpy as np

    x = frames - frames.mean(axis=1, keepdims=True)
    size = 2 * FRAME
    corr = np.fft.irfft(np.abs(np.fft.rfft(x, size, axis=1)) ** 2, axis=1)[:, :FRAME]
    corr /= (FRAME - np.arange(FRAME)) / FRAME * corr[:, :1] + 1e-9  # 修正窗口越往后重叠越少
    first, last = RATE // HIGHEST, RATE // LOWEST
    span = corr[:, first:last]
    peak = span.max(axis=1)
    # 取第一个接近最高的峰，免得把两倍周期当成基频
    lag = first + (span >= 0.9 * peak[:, None]).argmax(axis=1)
    lag = np.array([max(range(max(first, a - 3), min(last, a + 4)), key=lambda k: c[k]) for a, c in zip(lag, corr)])
    return RATE / lag[peak > 0.5]


def _frames(pcm: bytes) -> "np.ndarray":
    import numpy as np

    x = np.frombuffer(pcm, dtype="<i2").astype(np.float64) / 32768
    return np.lib.stride_tricks.sliding_window_view(np.pad(x, (0, max(0, FRAME - len(x)))), FRAME)[::HOP]


def _loudness(frames: "np.ndarray") -> "np.ndarray":
    import numpy as np

    return 20 * np.log10(np.sqrt((frames**2).mean(axis=1)) + 1e-6)


def has_voice(pcm: bytes) -> bool:
    """有没有人声：至少 0.15 秒带音高的声音。风声、敲击声和静音都不算。"""
    frames = _frames(pcm)
    frames = frames[_loudness(frames) > -55]
    return len(frames) >= 15 and len(_pitches(frames)) >= 15


def tone(pcm: bytes, text: str = "") -> dict[str, float | None]:
    """说话的样子，每项 0..1，算不准就是 None。

    energy 音量，pitch 音高，pace 语速（要有文字才能算），pauses 停顿占比，arousal 激动程度的粗略合成。
    只用来调画面的颜色和快慢。音量受麦克风远近影响，音高因人而异，**不是情绪诊断**，
    不能据此判断一个人开心、难过或有没有危险。
    """
    try:
        import numpy as np
    except ImportError:
        return dict(UNKNOWN)

    frames = _frames(pcm)
    loud = _loudness(frames)
    voiced = loud > max(np.percentile(loud, 95) - 25, -55)
    if voiced.sum() < 50:  # 不到半秒的声音，什么也说明不了
        return dict(UNKNOWN)

    where = np.flatnonzero(voiced)
    inside = voiced[where[0] : where[-1] + 1]
    # 连续 250 毫秒以上的安静才算停顿，字与字之间的缝不算
    edges = np.flatnonzero(np.diff(np.concatenate(([1], inside.astype(int), [1]))))
    gaps = [b - a for a, b in zip(edges[::2], edges[1::2]) if b - a >= 25]
    paused = sum(gaps) / len(inside)
    seconds = (len(inside) - sum(gaps)) * HOP / RATE

    heights = _pitches(frames[voiced])
    steady = len(heights) >= 30
    semitones = 12 * np.log2(heights / 100) if steady else None
    letters = sum(c.isalnum() for c in text)

    energy = _scale(float(np.mean(loud[voiced])), -45, -12)
    pitch = _scale(float(np.median(semitones)), -3, 20) if steady else None
    pace = _scale(letters / seconds, 1.5, 7) if letters >= 4 and seconds >= 1 else None
    lively = _scale(float(np.percentile(semitones, 90) - np.percentile(semitones, 10)), 2, 14) if steady else None

    parts = [(energy, 0.4), (lively, 0.35), (pace, 0.25)]
    known = [(v, w) for v, w in parts if v is not None]
    arousal = round(sum(v * w for v, w in known) / sum(w for _, w in known), 2) if len(known) >= 2 else None
    return {"energy": energy, "pitch": pitch, "pace": pace, "pauses": _scale(paused, 0, 0.5), "arousal": arousal}
