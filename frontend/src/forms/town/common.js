let able;

// 地图要 WebGL2。画不了的机器上，这几种形式不出现在可选的里面，主页就回到小树
export function canDraw() {
  if (typeof document === "undefined") return true;
  able ??= Boolean(document.createElement("canvas").getContext("webgl2"));
  return able;
}

export const tallyOf = (year, done, open) => [done && `${done} 栋楼`, open && `${open} 块空地`].filter(Boolean).join(" · ") || "还空着";
