import { qr } from "../lib/qr.js";

// 一张二维码。深色格子的颜色、白底和大小由用它的页面定。
export function QrCode({ text, label, edge = 4, ...rest }) {
  const grid = qr(text);
  const dots = grid.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  const size = grid.length + 2 * edge;
  return (
    <svg viewBox={`${-edge} ${-edge} ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges" {...rest}>
      <path d={dots} />
    </svg>
  );
}
