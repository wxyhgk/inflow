// 用 player（通话里的 <audio>）放出 AI 的声音，同时量两路声音的大小，给圆球用。声音不录下来。
const QUIET = -55; // 分贝
const LOUD = -18;

export const loudness = (samples) => {
  const power = samples.reduce((sum, s) => sum + s * s, 0) / samples.length;
  return Math.min(1, Math.max(0, (10 * Math.log10(power + 1e-9) - QUIET) / (LOUD - QUIET)));
};

export function listen({ mic, reply }, player) {
  player.srcObject = reply; // Chrome 里远端的声音要先接到播放器，才量得到
  player.play().catch(() => {});
  const context = new AudioContext();
  const meter = (stream) => {
    const node = context.createAnalyser();
    node.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(node);
    const samples = new Float32Array(node.fftSize);
    return () => {
      node.getFloatTimeDomainData(samples);
      return loudness(samples);
    };
  };
  const levels = { mine: meter(mic), theirs: meter(reply) };
  return {
    ...levels,
    close() {
      player.pause();
      player.srcObject = null;
      context.close();
    },
  };
}
