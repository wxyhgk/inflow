import { useEffect, useRef } from "react";
import { FRAGMENT, VERTEX } from "./shader.js";
import { isStill, watchStill } from "../motion/index.js";
import { mood, watchMood } from "../lib/mood.js";

const UNIFORMS = ["r", "t", "dawn", "meet", "energy", "dim", "side"];
const FRAME = 1000 / 30;

function compile(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const place = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(place);
  gl.vertexAttribPointer(place, 2, gl.FLOAT, false, 0, 0);
  return Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]));
}

// 山顶天光：把旅程的进度画成日出。没有 WebGL 时，露出 CSS 里的静态夜空。
export default function Sky() {
  const canvas = useRef(null);

  useEffect(() => {
    const element = canvas.current;
    const gl = element.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    const at = gl && compile(gl);
    if (!at) {
      element.hidden = true;
      return;
    }
    const now = { dawn: mood.dawn, meet: mood.meet, dim: 0, energy: 0, side: mood.side };
    let frame = 0;
    let last = 0;

    function draw(time) {
      // 限制像素量：画面本来就柔，低一些的分辨率看不出来，但省电得多。
      const scale = Math.min(window.devicePixelRatio, 1.5, Math.sqrt(1.6e6 / (innerWidth * innerHeight)));
      const [w, h] = [Math.round(innerWidth * scale), Math.round(innerHeight * scale)];
      if (element.width !== w || element.height !== h) {
        element.width = w;
        element.height = h;
        gl.viewport(0, 0, w, h);
      }
      // 窄屏上文字必然叠在太阳前面，所以把画面压暗
      const cover = !mood.bare && innerWidth < innerHeight * 1.2 ? 0.6 : 0;
      const dim = Math.max(mood.calm, mood.scroll, cover);
      const ease = isStill() ? 1 : 0.035;
      now.dawn += (mood.dawn - now.dawn) * ease;
      now.side += (mood.side - now.side) * ease;
      now.meet += (mood.meet - now.meet) * ease;
      now.dim += (dim - now.dim) * (isStill() ? 1 : 0.12);
      now.energy += (mood.energy - now.energy) * (isStill() ? 0 : 0.18);
      mood.energy *= 0.955;
      gl.uniform2f(at.r, w, h);
      gl.uniform1f(at.t, isStill() ? 40 : 40 + time / 1000);
      for (const name of UNIFORMS.slice(2)) gl.uniform1f(at[name], now[name]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function loop(time) {
      frame = requestAnimationFrame(loop);
      if (time - last < FRAME) return;
      last = time;
      draw(time);
    }

    // 减少动态效果时不循环，只在天色真正改变时重画一帧。
    function restart() {
      cancelAnimationFrame(frame);
      if (isStill()) draw(0);
      else frame = requestAnimationFrame(loop);
    }
    const redraw = () => isStill() && draw(0);
    const unwatch = watchMood(redraw);
    window.addEventListener("resize", redraw);
    const unwatchStill = watchStill(restart);
    restart();
    return () => {
      cancelAnimationFrame(frame);
      unwatch();
      window.removeEventListener("resize", redraw);
      unwatchStill();
    };
  }, []);

  return <canvas ref={canvas} className="sky" aria-hidden="true" />;
}
