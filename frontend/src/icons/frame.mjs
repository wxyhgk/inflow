// 所有图标共用的外框：圆形、同一片底色、同一道边。图标文件只画里面的内容。
// look 由主题的 icons.js 给出：
//   sky   [[位置, 颜色]…]  从上到下的底色
//   glow  [中心, 边缘] 或 null  主体背后的光
//   rim   颜色或 null  外圈
//   swap  {规范色: 主题色}  换掉 SPEC.md 里的六种颜色，不写就保持原色
export function frame(art, id, { sky, glow, rim, swap = {} }) {
  const inside = art.replace(/#[0-9A-F]{6}/gi, (color) => swap[color.toUpperCase()] ?? color);
  const stops = sky.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join("");
  const light = glow
    ? `<radialGradient id="${id}-g" cx="48" cy="60" r="40" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${glow[0]}" stop-opacity=".8"/><stop offset="1" stop-color="${glow[1]}" stop-opacity="0"/></radialGradient>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
<defs>
<clipPath id="${id}-c"><circle cx="48" cy="48" r="44"/></clipPath>
<linearGradient id="${id}-s" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient>
${light}
</defs>
<g clip-path="url(#${id}-c)"><rect width="96" height="96" fill="url(#${id}-s)"/>${glow ? `<rect width="96" height="96" fill="url(#${id}-g)"/>` : ""}
${inside}</g>
${rim ? `<circle cx="48" cy="48" r="44" fill="none" stroke="${rim}" stroke-opacity=".45" stroke-width="1.5"/>` : ""}
</svg>`;
}
