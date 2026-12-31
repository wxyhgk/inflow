// 主题可以在 colors 里给 confetti（五个 #RRGGBB）；没给就用多巴胺五色。
const DOPAMINE = ["#FF8A3D", "#FFC928", "#3CCB7F", "#4BB4FF", "#FF7FA0"];

const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export const hexes = (stage) => stage.colors.confetti ?? DOPAMINE;

// at 在 0..1 之间沿五色循环渐变，返回 [r, g, b]（0..255）
export function gradient(stage) {
  const stops = hexes(stage).map(parse);
  return (at) => {
    const x = (((at % 1) + 1) % 1) * stops.length;
    const [a, b] = [stops[Math.floor(x) % stops.length], stops[(Math.floor(x) + 1) % stops.length]];
    const t = x - Math.floor(x);
    return a.map((v, k) => v + (b[k] - v) * t);
  };
}
