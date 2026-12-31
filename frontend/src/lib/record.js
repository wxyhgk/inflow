// 麦克风 → 16 kHz 单声道 WAV。录音只在内存里，转成文字以后就没有了。
export const RATE = 16_000;
export const MAX_SECONDS = 55;

// 局域网的 http 页面里浏览器不给麦克风，这时不显示按钮。
export const canRecord = () =>
  Boolean(globalThis.isSecureContext && navigator.mediaDevices?.getUserMedia && globalThis.MediaRecorder);

export function wav(samples) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
  return new Blob([view], { type: "audio/wav" });
}

// 开始录；level() 是此刻多响（0–1），stop() 返回 WAV，cancel() 直接丢掉。到时间会自己停，并调用 onLimit。
export async function record(onLimit) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
  const recorder = new MediaRecorder(stream);
  const chunks = [];
  recorder.ondataavailable = (event) => chunks.push(event.data);
  const ended = new Promise((resolve) => (recorder.onstop = resolve));
  const timer = setTimeout(onLimit, MAX_SECONDS * 1000);
  const ears = new AudioContext();
  const meter = ears.createAnalyser();
  meter.fftSize = 512;
  ears.createMediaStreamSource(stream).connect(meter);
  const wave = new Float32Array(meter.fftSize);
  const close = () => {
    clearTimeout(timer);
    if (ears.state !== "closed") ears.close();
    if (recorder.state !== "inactive") recorder.stop();
    stream.getTracks().forEach((track) => track.stop());
  };
  recorder.start();
  return {
    level() {
      meter.getFloatTimeDomainData(wave);
      return Math.min(1, Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length) * 8);
    },
    cancel: close,
    async stop() {
      close();
      await ended;
      // 解码时顺便换成 16 kHz
      const sound = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await new Blob(chunks).arrayBuffer());
      return wav(sound.getChannelData(0));
    },
  };
}
