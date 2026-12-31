import { STYLE } from "./style.js";

const paint = (color) => `vec3(${[16, 8, 0].map((k) => (((color >> k) & 255) / 255).toFixed(3)).join()})`;
const { grass, sand, deep, water } = STYLE;

// 着色：黏土玩具的质感。日夜是同一套灯光在 night 0..1 之间过渡。
const HEAD = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
`;

const LIGHT = `
uniform vec3 sun; uniform vec3 eye; uniform float night, warm, snow, rain; uniform float ball; uniform sampler2DShadow shade; uniform float texel;
vec3 upAt(vec3 p) { return ball > 0. ? normalize(p) : vec3(0., 0., 1.); }
float shadowAt(vec3 s, float slope) {
  vec3 q = s * .5 + .5;
  if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) return 1.;
  q.z -= .0012 + .0035 * slope;
  float sum = 0.;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) sum += texture(shade, q + vec3(vec2(i, j) * texel * 1.5, 0.));
  return sum / 9.;
}
vec3 lit(vec3 color, vec3 n, vec3 p, vec3 s, float glow) {
  // 雪落在朝上的面上
  color = mix(color, mix(vec3(.80, .85, .95), vec3(.95, .97, 1.), night), snow * smoothstep(.35, .75, dot(n, upAt(p))) * .92 * (1. - glow));
  vec3 albedo = color * color;
  float face = dot(n, sun);
  float dark = shadowAt(s, 1. - max(face, 0.));
  float day = max(face * .92 + .08, 0.) * dark;
  float sky = .5 + .5 * dot(n, upAt(p));
  float side = ball > 0. ? smoothstep(-.35, .5, dot(normalize(p), sun)) : 1.;
  vec3 sunny = mix(vec3(1.32, 1.13, .86), vec3(1.5, .74, .42), warm) * day * (1. - .55 * rain) + mix(mix(vec3(.42, .30, .34), vec3(.50, .62, .86), sky), mix(vec3(.50, .24, .34), vec3(.66, .50, .80), sky), warm) * (.62 + .2 * side);
  vec3 moon = vec3(.30, .44, .95) * day * .95 + mix(vec3(.13, .07, .20), vec3(.15, .21, .52), sky) * .95;
  vec3 back = normalize(eye - p);
  float rim = pow(1. - max(dot(n, back), 0.), 3.);
  vec3 c = albedo * mix(sunny, moon, night) + rim * mix(vec3(.10, .10, .12), vec3(.05, .09, .25), night);
  c += albedo * glow * mix(.12 + warm * .7 + rain * .3, 1.75, night);
  c = c / (1. + max(max(c.r, c.g), c.b) * .22) * 1.1;
  return sqrt(c);
}
`;

export const THING_VERTEX = `${HEAD}
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 c;
uniform mat4 view, toSun; uniform mat3 spin; uniform vec3 base, axis, move; uniform vec2 stretch;
out vec3 vp, vn, vs; out vec4 vc;
void main() {
  vec3 d = spin * p - base; vec3 k = spin * n;
  float h = dot(d, axis);
  vec3 q = base + (d - h * axis) * stretch.x + axis * h * stretch.y + move;
  vp = q; vc = c;
  float m = dot(k, axis);
  vn = (k - m * axis) * stretch.y + axis * m * stretch.x;
  vs = (toSun * vec4(q, 1.)).xyz;
  gl_Position = view * vec4(q, 1.);
}`;

export const THING_FRAGMENT = `${HEAD}${LIGHT}
in vec3 vp, vn, vs; in vec4 vc; out vec4 o;
uniform float lift;
void main() { o = vec4(lit(min(vc.rgb * lift, 1.), normalize(vn), vp, vs, vc.a), 1.); }`;

export const SHADOW_VERTEX = `${HEAD}
layout(location=0) in vec3 p;
uniform mat4 toSun; uniform mat3 spin; uniform vec3 base, axis, move; uniform vec2 stretch;
void main() { vec3 d = spin * p - base; float h = dot(d, axis); gl_Position = toSun * vec4(base + (d - h * axis) * stretch.x + axis * h * stretch.y + move, 1.); }`;
export const SHADOW_FRAGMENT = `${HEAD}void main() {}`;

export const GROUND_VERTEX = `${HEAD}
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in float f; layout(location=3) in vec3 tint;
uniform mat4 view, toSun; uniform float ball, level, radius;
out vec3 vp, vn, vs, vt; out float vf;
void main() {
  vec3 q = p; vn = n; vf = f; vt = tint;
  if (level > -8.) { if (ball > 0.) { vn = normalize(p); q = vn * (radius + level); } else { q.z = level; vn = vec3(0., 0., 1.); } }
  vp = q; vs = (toSun * vec4(q, 1.)).xyz;
  gl_Position = view * vec4(q, 1.);
}`;

const NOISE = `
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float soft(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;

export const GROUND_FRAGMENT = `${HEAD}${LIGHT}${NOISE}
in vec3 vp, vn, vs, vt; in float vf; out vec4 o;
void main() {
  if (ball == 0. && vf < -.62) discard;
  float patchy = soft(vp * 1.1) * .6 + soft(vp * 3.7) * .4;
  vec3 grass = mix(${paint(grass[0])}, ${paint(grass[1])}, smoothstep(.35, .65, patchy));
  if (dot(vt, vt) > 0.) grass = mix(vt * .93, min(vt * 1.08, 1.), smoothstep(.35, .65, patchy));
  vec3 sand = mix(${paint(sand[0])}, ${paint(sand[1])}, soft(vp * 6.));
  sand = mix(sand, sand * vec3(1.12, .93, .92), night);
  vec3 deep = ${paint(deep)};
  float edge = vf + (patchy - .5) * .16;
  vec3 c = ball > 0. ? mix(sand, grass, smoothstep(.10, .14, edge)) : mix(sand, grass, smoothstep(.30, .345, edge));
  c = mix(c, c * .86, smoothstep(.05, .0, vf));
  c = mix(deep, c, smoothstep(-.75, -.12, vf));
  o = vec4(lit(c, normalize(vn), vp, vs, 0.), 1.);
}`;

export const WATER_FRAGMENT = `${HEAD}${LIGHT}${NOISE}
in vec3 vp, vn, vs; in float vf; out vec4 o;
uniform float time, sea;
void main() {
  float off = -vf + .02;
  float wob = soft(vp * 2.2 + time * .12) - .5;
  vec3 shallow = mix(${paint(water.day[0])}, ${paint(water.night[0])}, night);
  vec3 blue = mix(${paint(water.day[1])}, ${paint(water.night[1])}, night);
  vec3 far = mix(${paint(water.day[2])}, ${paint(water.night[2])}, night);
  vec3 c = mix(shallow, blue, smoothstep(.0, .95, off));
  c = mix(c, far, smoothstep(.8, 2.6, off));
  c = mix(c, c * vec3(1.12, .82, .86) + vec3(.16, .05, .02), warm * (1. - night));
  c *= 1. - .22 * rain;
  // 岸边一圈白，再有几圈往外荡开的细浪
  float foam = ball > 0. ? smoothstep(.12, .07, off + wob * .1) : smoothstep(.17, .11, off + wob * .12);
  float ring = abs(fract(off * 1.55 - time * .16 + wob * .35) - .5);
  foam = max(foam, smoothstep(.055, .02, ring) * smoothstep(1.7, .25, off) * smoothstep(.12, .3, off) * .62);
  float glint = smoothstep(.80, .95, soft(vp * vec3(4., 13., 9.) + vec3(time * .35, -time * .5, time * .1))) * .8;
  float dark = shadowAt(vs, 0.);
  c *= mix(.80, 1., dark);
  vec3 u = upAt(vp);
  float side = ball > 0. ? mix(.42, 1.06, smoothstep(-.5, .6, dot(u, sun))) : 1.;
  c *= mix(side, .55 + .5 * side, night);
  c += glint * mix(vec3(.30), vec3(.22, .26, .5), night) * smoothstep(.2, .8, off);
  c = mix(c, mix(vec3(1.), vec3(.62, .76, 1.), night), foam * mix(1., .8, night));
  if (ball > 0.) {
    float rim = pow(1. - max(dot(u, normalize(eye - vp)), 0.), 2.5);
    c += rim * mix(vec3(.45, .55, .55), vec3(.28, .30, .75), night);
    o = vec4(min(c, 1.), 1.) ;
    return;
  }
  float a = (1. - smoothstep(sea * .34, sea * .93, off + wob * .5)) * mix(1., .96, night);
  a = max(a * smoothstep(-.05, .1, off + .1), foam * a);
  o = vec4(min(c, 1.) * a, a);
}`;

// 夜里的光：灯和窗前的一团，以及落在地上的一片
export const GLOW_VERTEX = `${HEAD}
layout(location=0) in vec2 corner; layout(location=1) in vec4 at; layout(location=2) in vec4 tint;
uniform mat4 view; uniform vec3 right, up; uniform float ball, flatly, night, radius;
out vec2 v; out vec3 color;
void main() {
  v = corner; color = tint.rgb;
  vec3 u = ball > 0. ? normalize(at.xyz) : vec3(0., 0., 1.);
  vec3 c = at.xyz; float s = at.w * (flatly > 0. ? .95 : .42);
  vec3 a = right, b = up;
  if (flatly > 0.) {
    c = ball > 0. ? u * (radius + .05) : vec3(at.xy, .05);
    a = normalize(cross(u, abs(u.z) > .9 ? vec3(0., 1., 0.) : vec3(0., 0., 1.))); b = cross(u, a);
  }
  gl_Position = view * vec4(c + (a * corner.x + b * corner.y) * s, 1.);
  if (flatly < 1.) gl_Position.z -= .012 * gl_Position.w * .2;
}`;
export const GLOW_FRAGMENT = `${HEAD}
in vec2 v; in vec3 color; out vec4 o; uniform float flatly, night;
void main() { float d = max(0., 1. - length(v)); float a = flatly > 0. ? d * d * .42 : d * d * d * .85; o = vec4(color * a * night, 0.); }`;

// 星球背后的一圈大气
export const HALO_VERTEX = `${HEAD}
layout(location=0) in vec2 corner; uniform mat4 view; uniform vec3 right, up; uniform float radius; out vec2 v;
void main() { v = corner * 1.75; gl_Position = view * vec4((right * corner.x + up * corner.y) * radius * 1.75, 1.); }`;
export const HALO_FRAGMENT = `${HEAD}
in vec2 v; out vec4 o; uniform float night; uniform vec2 toward;
void main() {
  float d = length(v); float side = .62 + .38 * dot(v / max(d, .001), toward);
  float a = d < 1. ? .9 : exp(-(d - 1.) * 7.5) * .75 + exp(-(d - 1.) * 2.6) * .16;
  a *= smoothstep(1.75, 1.35, d) * side;
  vec3 c = mix(vec3(.62, .86, 1.), vec3(.42, .45, 1.), night);
  o = vec4(c * a, a * mix(.7, .35, night));
}`;
