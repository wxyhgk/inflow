"""宣传片的配乐和音效，全部现算，没有用任何现成的录音或旋律。

python3 music.py            读 cues.json，写出 audio.wav
"""

import json
import sys
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

HERE = Path(__file__).parent
SR = 48_000
BEAT = 60 / 110
rng = np.random.default_rng(7)

CUES = json.loads((HERE / "cues.json").read_text()) if (HERE / "cues.json").exists() else {"beats": 104, "scenes": [], "hits": []}
BEATS = int(CUES["beats"])
LONG = int(round(BEATS * BEAT * SR))
TAIL = SR * 4

hz = lambda n: 440 * 2 ** ((n - 69) / 12)
clock = lambda s: np.arange(int(s * SR)) / SR


def soft(x, low=None, high=None):
    if low:
        x = sosfilt(butter(2, low, "high", fs=SR, output="sos"), x)
    if high:
        x = sosfilt(butter(2, high, "low", fs=SR, output="sos"), x)
    return x


class Track:
    def __init__(self):
        self.out = np.zeros((LONG + TAIL, 2))

    def put(self, beat, sound, gain=1.0, pan=0.0):
        at = int(beat * BEAT * SR)
        if at < 0 or at >= LONG:
            return
        sound = sound[: len(self.out) - at]
        a = (pan + 1) * np.pi / 4
        self.out[at : at + len(sound), 0] += sound * gain * np.cos(a)
        self.out[at : at + len(sound), 1] += sound * gain * np.sin(a)


def marimba(n, long=1.1):
    """木琴：基音加第四倍的泛音，敲下去有一点木头声。"""
    t, f = clock(long), hz(n)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t * 5.5) + 0.32 * np.sin(2 * np.pi * f * 3.98 * t) * np.exp(-t * 16)
    x += 0.08 * np.sin(2 * np.pi * f * 9.6 * t) * np.exp(-t * 40)
    return x * np.minimum(1, t / 0.002)


def pluck(n, long=1.6):
    """拨弦（Karplus-Strong）。"""
    size = int(SR / hz(n))
    line, out = soft(rng.uniform(-1, 1, size), high=5200), np.zeros(int(long * SR))
    for i in range(0, len(out), size):
        part = out[i : i + size]
        part[:] = line[: len(part)]
        line = 0.992 * (0.55 * line + 0.45 * np.roll(line, 1))
    return out * np.linspace(1, 0, len(out)) ** 1.5


def bell(n, long=2.4):
    t, f = clock(long), hz(n)
    return sum(g * np.sin(2 * np.pi * f * m * t) * np.exp(-t * d) for m, g, d in [(1, 1, 2.2), (2.01, 0.45, 3.6), (3.02, 0.18, 6), (5.4, 0.06, 11)]) * np.minimum(1, t / 0.003)


def bass(n, beats):
    t, f = clock(beats * BEAT), hz(n)
    x = np.sin(2 * np.pi * f * t) + 0.28 * np.sin(4 * np.pi * f * t) + 0.08 * np.sin(6 * np.pi * f * t)
    return x * np.minimum(1, t / 0.01) * np.minimum(1, (t[-1] - t) / 0.06) * np.exp(-t * 0.9)


def pad(notes, beats):
    t, x = clock(beats * BEAT + 0.8), 0
    for n in notes:
        for cents in (-6, 5):
            f = hz(n + cents / 100)
            x = x + sum(np.sin(2 * np.pi * f * k * t + rng.uniform(0, 6)) / k**1.8 for k in (1, 2, 3, 4))
    x = soft(x, 140, 1800) / len(notes)
    return x * np.minimum(1, t / 0.5) * np.minimum(1, (t[-1] - t) / 0.8)


def kick():
    t = clock(0.32)
    return np.sin(2 * np.pi * (48 * t + 26 * (1 - np.exp(-t * 34)) / 8)) * np.exp(-t * 11) * np.minimum(1, t / 0.001)


def snap():
    t = clock(0.16)
    return soft(rng.normal(0, 1, len(t)), 1100, 6500) * (np.exp(-t * 42) + 0.6 * np.exp(-np.abs(t - 0.014) * 160))


def shake(open_=False):
    t = clock(0.09)
    return soft(rng.normal(0, 1, len(t)), 6500) * np.exp(-t * (32 if open_ else 65)) * np.minimum(1, t / 0.004)


def whoosh(beats=2.0, up=True):
    t = clock(beats * BEAT)
    k = t / t[-1]
    k = k if up else 1 - k
    noise, x = rng.normal(0, 1, len(t)), np.zeros(len(t))
    bands = [(300, 700), (700, 1500), (1500, 3000), (3000, 6000)]
    for i, (a, b) in enumerate(bands):
        x += soft(noise, a, b) * np.exp(-((k * 4 - i - 0.5) ** 2))
    return x * np.sin(np.pi * t / t[-1]) ** 1.5


def pop(n, long=0.35):
    """冒出来的一下：音高很快地往上滑。"""
    t, f = clock(long), hz(n)
    return np.sin(2 * np.pi * np.cumsum(f * (1 - 0.45 * np.exp(-t * 45))) / SR) * np.exp(-t * 14) * np.minimum(1, t / 0.002)


# D 大调，四小节一圈：低音、铺底、分解和弦
CHORDS = [
    (38, [62, 66, 69, 76]),
    (43, [59, 62, 66, 69]),
    (47 - 12, [59, 62, 66, 73]),
    (45 - 12, [57, 61, 64, 71]),
]
FIGURE = [0, 2, 1, 3, 2, 1, 3, 2]  # 八分音符走法
# 主题：两小节一句，(第几拍, 音, 多响)
TUNE = [
    [(0, 78, 1), (0.75, 81, 0.8), (1.5, 78, 0.8), (2.5, 76, 0.9), (3.5, 74, 0.7), (4, 71, 1), (5.5, 74, 0.8), (6.5, 76, 0.8)],
    [(0, 78, 1), (0.75, 83, 0.8), (1.5, 81, 0.9), (2.5, 78, 0.8), (4, 76, 1), (4.75, 73, 0.7), (5.5, 76, 0.8), (6.5, 69, 0.7)],
]


def level(b):
    """整片的起伏：安静开头，长楼时起来，聊天时收一口气，最后全开。"""
    p = b / BEATS
    calm = next((s for s, name in CUES["scenes"] if any(w in name for w in ("聊聊", "光球", "live", "talk"))), None)
    ends = next((s for s, _ in CUES["scenes"] if calm is not None and s > calm), None)
    if calm is not None and ends and calm <= b < ends:
        return 1
    return 0 if p < 0.08 else 1 if p < 0.2 else 2 if p < 0.48 else 3


def compose():
    music, drums, room = Track(), Track(), Track()
    close = BEATS - 8  # 最后两小节只留尾音
    for bar in range(0, BEATS // 4):
        b, (root, notes) = bar * 4, CHORDS[bar % 4]
        how = level(b)
        if b >= close:
            continue
        room.put(b, pad(notes, 4), 0.085 if how else 0.07)
        for i, step in enumerate(FIGURE):
            if how == 0 and i % 2:
                continue
            n = notes[step] + (12 if how == 3 and i in (3, 6) else 0)
            music.put(b + i / 2, pluck(n), 0.2 if how else 0.15, -0.35 + 0.1 * step)
        if how >= 1:
            music.put(b, bass(root, 1.8), 0.34)
            music.put(b + 2.5, bass(root + (12 if how > 1 else 0), 1.3), 0.24)
        if how >= 2:
            for at, n, g in TUNE[(bar // 2) % 2]:
                if at // 4 == bar % 2:
                    music.put(b + at % 4, marimba(n), 0.21 * g, 0.25)
                    if how == 3:
                        room.put(b + at % 4, bell(n + 12), 0.028 * g, 0.4)
            for q in (0, 2):
                drums.put(b + q, kick(), 0.5)
            for q in (1, 3):
                drums.put(b + q, snap(), 0.13, 0.08)
        elif how == 1:
            drums.put(b, kick(), 0.3)
        if how >= 1:
            for i in range(8 if how < 3 else 16):
                step = i / (2 if how < 3 else 4)
                drums.put(b + step, shake(i % 4 == 2), (0.05 if i % 2 else 0.03) * how / 2, -0.3)
    # 收尾：一个敞开的和弦，慢慢散掉
    for i, n in enumerate([50, 57, 62, 66, 69, 74, 76, 81]):
        music.put(close + i * 0.09, pluck(n, 3.6), 0.2, -0.4 + i * 0.1)
        room.put(close + i * 0.09, bell(n + 12, 3.5), 0.03, 0.4 - i * 0.1)
    room.put(close, pad([62, 66, 69, 76], 6), 0.09)
    music.put(close, bass(38, 5), 0.34)
    return music.out, drums.out, room.out


def effects():
    fx, scale = Track(), [74, 76, 78, 81, 83, 86, 88, 90]
    count = {}
    for beat, kind in CUES["hits"]:
        k = count[kind] = count.get(kind, -1) + 1
        side = [-0.4, 0.4, -0.15, 0.2][k % 4]
        n = scale[k % len(scale)]
        if kind in ("grow", "agent", "chat", "spot"):
            fx.put(beat, pop(n - (12 if kind == "spot" else 0)), 0.16, side)
            if kind in ("grow", "agent"):
                fx.put(beat + 0.04, bell(n + 12, 1.2), 0.05, side)
        elif kind == "bridge":
            for i, m in enumerate([62, 66, 69, 74, 78]):
                fx.put(beat + i * 0.12, marimba(m + 12), 0.13, -0.5 + i * 0.25)
        elif kind == "card":
            fx.put(beat - 0.4, whoosh(0.8), 0.05, side)
            fx.put(beat, pop(81), 0.14, side)
        elif kind == "join":
            fx.put(beat, pop(62, 0.5), 0.2)
            fx.put(beat, bell(n), 0.06, side)
        elif kind in ("heart", "logo"):
            fx.put(beat - 1.5, whoosh(1.5), 0.09)
            for i, m in enumerate([74, 78, 81, 86, 90]):
                fx.put(beat + i * 0.06, bell(m), 0.055, -0.4 + i * 0.2)
            fx.put(beat, kick(), 0.45)
        elif kind == "badge":
            fx.put(beat, bell(81), 0.08)
            fx.put(beat + 0.25, bell(86), 0.07)
    for start, _ in CUES["scenes"][1:]:
        fx.put(start - 1.2, whoosh(1.6), 0.045)
    return fx.out


def hall(x):
    t = clock(1.7)
    wet = []
    for c in range(2):
        tail = soft(rng.normal(0, 1, len(t)), 250, 5200) * np.exp(-t * 4.2)
        tail[: int(0.012 * SR)] = 0
        wet.append(fftconvolve(x[:, c], tail / np.sqrt((tail**2).sum()))[: len(x)])
    return np.stack(wet, 1)


def loud(x):
    """按 ITU-R BS.1770 近似算响度（LUFS），带门限。"""
    from scipy.signal import lfilter

    y = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], x, axis=0)
    y = lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], y, axis=0)
    size, hop = int(0.4 * SR), int(0.1 * SR)
    power = np.array([(y[i : i + size] ** 2).mean(0).sum() for i in range(0, len(y) - size, hop)])
    lufs = lambda p: -0.691 + 10 * np.log10(p + 1e-12)
    kept = power[lufs(power) > -70]
    return lufs(kept[lufs(kept) > lufs(kept.mean()) - 10].mean())


def main():
    music, drums, room = compose()
    fx = effects()
    mix = music + drums + room * 0.8 + fx + hall(music * 0.22 + room * 0.5 + fx * 0.35 + drums * 0.05)
    mix = soft(mix.T, 28).T[:LONG]
    fade = int(2.2 * SR)
    mix[-fade:] *= (np.cos(np.linspace(0, np.pi, fade)) * 0.5 + 0.5)[:, None]
    for _ in range(4):
        mix *= 10 ** ((-15 - loud(mix)) / 20)
        mix = np.where(np.abs(mix) > 0.6, np.sign(mix) * (0.6 + 0.28 * np.tanh((np.abs(mix) - 0.6) / 0.28)), mix)
    wavfile.write(HERE / "audio.wav", SR, (mix * 32767).astype(np.int16))
    print(f"{len(mix) / SR:.2f} 秒，{loud(mix):.1f} LUFS，峰值 {20 * np.log10(np.abs(mix).max()):.1f} dBFS，{len(CUES['hits'])} 个落点")


if __name__ == "__main__":
    sys.exit(main())
