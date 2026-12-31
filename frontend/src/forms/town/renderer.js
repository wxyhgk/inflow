import * as code from "./shaders.js";
import { WATER } from "./ground.js";

// WebGL2 画一座城。只认三角形、地面和灯，不知道什么是岛、什么是星球。
const SHADE = 2048;
const STRIDE = 28; // 位置 3、法线 3、颜色 1

export class Renderer {
  // 没有 WebGL2 时返回 null，由调用的人换一种画法
  static make() {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance" });
    return gl && new Renderer(canvas, gl);
  }

  constructor(canvas, gl) {
    Object.assign(this, { canvas, gl });
    const link = (vertex, fragment) => program(gl, vertex, fragment);
    this.thing = link(code.THING_VERTEX, code.THING_FRAGMENT);
    this.caster = link(code.SHADOW_VERTEX, code.SHADOW_FRAGMENT);
    this.earth = link(code.GROUND_VERTEX, code.GROUND_FRAGMENT);
    this.earthCaster = link(code.GROUND_VERTEX, code.SHADOW_FRAGMENT);
    this.water = link(code.GROUND_VERTEX, code.WATER_FRAGMENT);
    this.glow = link(code.GLOW_VERTEX, code.GLOW_FRAGMENT);
    this.halo = link(code.HALO_VERTEX, code.HALO_FRAGMENT);

    this.shade = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shade);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADE, SHADE);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    this.shadeFrame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadeFrame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shade, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.corners = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.still = this.batch(); // 不动的
    this.live = this.batch(); // 每帧可能重来的：正在伸出去的路
    this.floors = []; // 第一块是自己的，后面是邻岛的
    this.lamps = { vao: gl.createVertexArray(), data: gl.createBuffer(), count: 0 };
    this.haloShape = gl.createVertexArray();
    gl.bindVertexArray(this.haloShape);
    this.corner();
    gl.bindVertexArray(null);
  }

  corner() {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }

  batch() {
    const { gl } = this;
    const one = { vao: gl.createVertexArray(), verts: gl.createBuffer(), index: gl.createBuffer(), count: 0 };
    gl.bindVertexArray(one.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, one.verts);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, one.index);
    [[0, 3, gl.FLOAT, false, 0], [1, 3, gl.FLOAT, false, 12], [2, 4, gl.UNSIGNED_BYTE, true, 24]].forEach(([at, ...rest]) => {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, rest[0], rest[1], rest[2], STRIDE, rest[3]);
    });
    gl.bindVertexArray(null);
    return one;
  }

  // things = [{ mesh, at }…] 按顺序接成一块；返回每一份在里面的 [起点, 个数]
  fill(batch, things) {
    const { gl } = this;
    const points = things.reduce((sum, { mesh }) => sum + mesh.colors.length, 0);
    const corners = things.reduce((sum, { mesh }) => sum + mesh.index.length, 0);
    const bytes = new ArrayBuffer(points * STRIDE);
    const [floats, tints, index] = [new Float32Array(bytes), new Uint32Array(bytes), new Uint32Array(corners)];
    let [v, i] = [0, 0];
    const ranges = things.map(({ mesh, at = [0, 0, 0] }) => {
      const [firstPoint, first] = [v, i];
      const { verts, colors } = mesh;
      const [x, y, z] = at;
      for (let k = 0; k < colors.length; k++, v++) {
        const [to, from] = [v * 7, k * 6];
        floats[to] = verts[from] + x;
        floats[to + 1] = verts[from + 1] + y;
        floats[to + 2] = verts[from + 2] + z;
        for (let q = 3; q < 6; q++) floats[to + q] = verts[from + q];
        tints[v * 7 + 6] = colors[k];
      }
      for (const k of mesh.index) index[i++] = firstPoint + k;
      return [first, i - first];
    });
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, batch.verts);
    gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, batch.index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.DYNAMIC_DRAW);
    batch.count = i;
    return ranges;
  }

  ground({ verts, index, tints }, at = 0) {
    const { gl } = this;
    const floor = (this.floors[at] ??= { vao: gl.createVertexArray(), verts: gl.createBuffer(), index: gl.createBuffer(), tints: gl.createBuffer(), count: 0 });
    gl.bindVertexArray(floor.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, floor.verts);
    if (floor.count !== index.length) {
      floor.count = index.length;
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      [[0, 3, 0], [1, 3, 12], [2, 1, 24]].forEach(([at, size, from]) => {
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, size, gl.FLOAT, false, STRIDE, from);
      });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, floor.index);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    } else gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts);
    if (tints) {
      gl.bindBuffer(gl.ARRAY_BUFFER, floor.tints);
      gl.bufferData(gl.ARRAY_BUFFER, tints, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(null);
  }

  // 只留前几块地面
  keep(count) {
    const { gl } = this;
    for (const floor of this.floors.splice(count)) {
      gl.deleteVertexArray(floor.vao);
      [floor.verts, floor.index, floor.tints].forEach((buffer) => gl.deleteBuffer(buffer));
    }
  }

  lights(list) {
    const { gl, lamps } = this;
    const data = new Float32Array(list.length * 7);
    list.forEach(([x, y, z, size, color], i) => data.set([x, y, z, size, (color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255], i * 7));
    lamps.count = list.length;
    gl.bindVertexArray(lamps.vao);
    this.corner();
    gl.bindBuffer(gl.ARRAY_BUFFER, lamps.data);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    for (const [at, size, from] of [[1, 4, 0], [2, 3, 16]]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, STRIDE, from);
      gl.vertexAttribDivisor(at, 1);
    }
    gl.bindVertexArray(null);
  }

  // world：{ view 镜头, sun 太阳方向, night 0..1, ball 星球半径或 0, reach 影子要罩住多大, center, time, sea 海有多宽, detail 画多细 0..1 }
  // draws：[{ batch, first, count, base, axis, stretch, move, spin, lift, quiet 不投影 }…]
  draw(world, draws, dirty) {
    const { gl, canvas } = this;
    const { view, night, ball } = world;
    const { w, h, dpr } = world;
    // 画布跟着一起缩：抗锯齿和拷到页面上都按整张画布收费，空着的地方也算
    const [width, tall] = [w, h].map((size) => Math.round(size * dpr * (world.detail ?? 1)));
    if (canvas.width !== width || canvas.height !== tall) Object.assign(canvas, { width, height: tall });
    const cast = castFrom(world.sun, world.center, world.reach);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    const floors = () => {
      for (const floor of this.floors) {
        gl.bindVertexArray(floor.vao);
        gl.drawElements(gl.TRIANGLES, floor.count, gl.UNSIGNED_INT, 0);
      }
    };
    const things = (p) => {
      let now = null;
      for (const d of draws) {
        if (!d.count || d.stretch?.[1] === 0 || (d.quiet && p === this.caster)) continue;
        if (now !== d.batch) gl.bindVertexArray((now = d.batch).vao);
        gl.uniform3fv(p.at("base"), d.base ?? [0, 0, 0]);
        gl.uniform3fv(p.at("axis"), d.axis ?? [0, 0, 1]);
        gl.uniform3fv(p.at("move"), d.move ?? [0, 0, 0]);
        gl.uniform2fv(p.at("stretch"), d.stretch ?? [1, 1]);
        gl.uniformMatrix3fv(p.at("spin"), false, d.spin ?? [1, 0, 0, 0, 1, 0, 0, 0, 1]);
        if (p === this.thing) gl.uniform1f(p.at("lift"), d.lift ?? 1);
        gl.drawElements(gl.TRIANGLES, d.count, gl.UNSIGNED_INT, d.first * 4);
      }
    };

    if (dirty) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadeFrame);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.viewport(0, 0, SHADE, SHADE);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.caster.use();
      gl.uniformMatrix4fv(this.caster.at("toSun"), false, cast);
      things(this.caster);
      if (ball) {
        // 星球自己也挡光
        this.earthCaster.use();
        gl.uniformMatrix4fv(this.earthCaster.at("view"), false, cast);
        gl.uniform1f(this.earthCaster.at("level"), -9);
        gl.colorMask(false, false, false, false);
        floors();
        gl.colorMask(true, true, true, true);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    gl.viewport(0, 0, width, tall);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, this.shade);
    const light = (p) => {
      p.use();
      gl.uniformMatrix4fv(p.at("view"), false, view.matrix);
      gl.uniformMatrix4fv(p.at("toSun"), false, cast);
      gl.uniform3fv(p.at("sun"), world.sun);
      gl.uniform3fv(p.at("eye"), view.eye);
      gl.uniform1f(p.at("night"), night);
      gl.uniform1f(p.at("warm"), world.warm);
      gl.uniform1f(p.at("snow"), world.snow);
      gl.uniform1f(p.at("rain"), world.rain);
      gl.uniform1f(p.at("ball"), ball);
      gl.uniform1f(p.at("texel"), 1 / SHADE);
    };
    if (ball) {
      gl.disable(gl.DEPTH_TEST);
      this.halo.use();
      gl.uniformMatrix4fv(this.halo.at("view"), false, view.matrix);
      gl.uniform3fv(this.halo.at("right"), view.right);
      gl.uniform3fv(this.halo.at("up"), view.up);
      gl.uniform1f(this.halo.at("radius"), ball);
      gl.uniform1f(this.halo.at("night"), night);
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      gl.uniform2f(this.halo.at("toward"), dot(world.sun, view.right), dot(world.sun, view.up));
      gl.bindVertexArray(this.haloShape);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
    }
    light(this.thing);
    things(this.thing);

    const floor = (p, level) => {
      light(p);
      gl.uniform1f(p.at("level"), level);
      gl.uniform1f(p.at("radius"), ball);
      floors();
    };
    if (ball) floor(this.earth, -9);
    else {
      // 海是半透明的，会淡进背景：深水底下的地面不画出来
      floor(this.earth, -9);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    light(this.water);
    gl.uniform1f(this.water.at("time"), world.time);
    gl.uniform1f(this.water.at("sea"), world.sea);
    gl.uniform1f(this.water.at("level"), WATER);
    gl.uniform1f(this.water.at("radius"), ball);
    gl.depthMask(false); // 几片海叠在一起，互相不挡
    floors();
    gl.depthMask(true);

    if (night > 0.01 && this.lamps.count) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      this.glow.use();
      gl.uniformMatrix4fv(this.glow.at("view"), false, view.matrix);
      gl.uniform3fv(this.glow.at("right"), view.right);
      gl.uniform3fv(this.glow.at("up"), view.up);
      gl.uniform1f(this.glow.at("ball"), ball);
      gl.uniform1f(this.glow.at("radius"), ball);
      gl.uniform1f(this.glow.at("night"), night);
      gl.bindVertexArray(this.lamps.vao);
      for (const flatly of [1, 0]) {
        gl.uniform1f(this.glow.at("flatly"), flatly);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.lamps.count);
      }
      gl.depthMask(true);
    }
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    return canvas;
  }

  destroy() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

// 太阳看出去的正交投影，罩住以 center 为中心、半径 reach 的一片
function castFrom(sun, center, reach) {
  const side = Math.abs(sun[2]) > 0.98 ? [1, 0, 0] : normal([-sun[1], sun[0], 0]);
  const up = [sun[1] * side[2] - sun[2] * side[1], sun[2] * side[0] - sun[0] * side[2], sun[0] * side[1] - sun[1] * side[0]];
  const rows = [side, up, sun.map((k) => -k)].map((v, i) => {
    const s = 1 / (i === 2 ? reach + 3 : reach);
    return [...v.map((k) => k * s), -(v[0] * center[0] + v[1] * center[1] + v[2] * center[2]) * s];
  });
  rows.push([0, 0, 0, 1]);
  return new Float32Array([0, 1, 2, 3].flatMap((c) => rows.map((m) => m[c])));
}

export function normal(v) {
  const long = Math.hypot(...v) || 1;
  return v.map((k) => k / long);
}

function program(gl, vertex, fragment) {
  const p = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const s = gl.createShader(kind);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const places = new Map();
  return {
    use: () => gl.useProgram(p),
    at(name) {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(p, name));
      return places.get(name);
    },
  };
}
