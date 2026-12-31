"""听写子进程：python -m app.models.hear_worker 模型目录。

标准输入收「长度 + PCM」，标准输出回「长度 + JSON」。父进程一退出，读到末尾就跟着退出。
录音只在内存里，不写文件，也不打印。
"""

import json
import os
import struct
import sys

# 句子范例：引导 whisper 用简体中文和标点，本身不是要识别的内容
PROMPT = "以下是普通话，用简体中文和标点记录。"
SILENCE = 0.004  # 整段都比这还轻，就当没有说话；whisper 遇到静音会凭空编字


def main() -> None:
    out = os.fdopen(os.dup(1), "wb")
    os.dup2(2, 1)  # 库里若有 print，不能混进结果

    def send(answer: dict) -> None:
        body = json.dumps(answer, ensure_ascii=False).encode()
        out.write(struct.pack(">I", len(body)) + body)
        out.flush()

    try:
        import mlx_whisper
        import numpy as np

        def listen(audio) -> str:
            found = mlx_whisper.transcribe(
                audio, path_or_hf_repo=sys.argv[1], language="zh", task="transcribe", initial_prompt=PROMPT,
                temperature=(0.0, 0.4), condition_on_previous_text=False, verbose=None,
            )
            heard = [s["text"] for s in found["segments"] if s["no_speech_prob"] < 0.6 or s["avg_logprob"] > -0.6]
            text = "".join(heard).strip()
            return "" if text.strip("。") in PROMPT else text

        listen(np.zeros(16_000, dtype=np.float32))  # 真正加载权重
    except Exception as error:  # noqa: BLE001
        send({"error": type(error).__name__})
        return
    send({"ready": True})

    source = sys.stdin.buffer
    while len(head := source.read(4)) == 4:
        pcm = source.read(struct.unpack(">I", head)[0])
        try:
            audio = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
            send({"text": listen(audio) if np.sqrt(np.mean(audio**2)) > SILENCE else ""})
        except Exception as error:  # noqa: BLE001
            send({"error": type(error).__name__})


if __name__ == "__main__":
    main()
