// 小镇的着色，照网页的 frontend/src/forms/town/shaders.js 改写：黏土玩具的质感，日夜是同一套灯光在 night 0…1 之间过渡。
// 沙滩和海的颜色由 Painter 从 town.json 传进来；草色每个点不一样，跟着地面来。
#include <metal_stdlib>
using namespace metal;

struct World {
    float4x4 view, toSun;
    float4 sun, eye, right, up;
    float night, warm, time, sea;
    float level, texel, grown, span; // grown：地面从旧的样子变到新的样子走了几成
    float2 size;
    float glow, spare; // glow：灯亮起来几成
};

struct Paint { float4 sand[2], deep, day[3], dark[3]; };

struct Stretch {
    float4 base, axis;
    float2 stretch;
    float lift, reach; // reach：离广场多远以内才画，路就是这样伸出去的
};

struct Lit {
    float4 at [[position]];
    float3 p, n, s;
    float4 color;
    float inside, lift [[flat]], reach [[flat]];
};

constexpr sampler shade(filter::linear, compare_func::less_equal, address::clamp_to_edge);

static float shadowAt(depth2d<float> map, constant World &w, float3 s, float slope) {
    float2 q = float2(s.x * .5 + .5, .5 - s.y * .5);
    if (any(q < 0) || any(q > 1)) return 1;
    float z = s.z - (.0012 + .0035 * slope), sum = 0;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) sum += map.sample_compare(shade, q + float2(i, j) * w.texel * 1.5, z);
    return sum / 9;
}

static float3 lit(depth2d<float> map, constant World &w, float3 color, float3 n, float3 p, float3 s, float glow) {
    float3 albedo = color * color;
    float face = dot(n, w.sun.xyz);
    float day = max(face * .92 + .08, 0.) * shadowAt(map, w, s, 1 - max(face, 0.));
    float sky = .5 + .5 * n.z;
    float3 sunny = mix(float3(1.32, 1.13, .86), float3(1.5, .74, .42), w.warm) * day
        + mix(mix(float3(.42, .30, .34), float3(.50, .62, .86), sky), mix(float3(.50, .24, .34), float3(.66, .50, .80), sky), w.warm) * .82;
    float3 moon = float3(.30, .44, .95) * day * .95 + mix(float3(.13, .07, .20), float3(.15, .21, .52), sky) * .95;
    float rim = pow(1 - max(dot(n, normalize(w.eye.xyz - p)), 0.), 3.);
    float3 c = albedo * mix(sunny, moon, w.night) + rim * mix(float3(.10, .10, .12), float3(.05, .09, .25), w.night);
    c += albedo * glow * mix(.12 + w.warm * .7, 1.75, w.night);
    c = c / (1 + max(max(c.r, c.g), c.b) * .22) * 1.1;
    return sqrt(c);
}

static float hash(float3 p) { p = fract(p * .3183099 + .1); p *= 17; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
static float soft(float3 x) {
    float3 i = floor(x), f = fract(x);
    f = f * f * (3 - 2 * f);
    return mix(mix(mix(hash(i), hash(i + float3(1, 0, 0)), f.x), mix(hash(i + float3(0, 1, 0)), hash(i + float3(1, 1, 0)), f.x), f.y),
               mix(mix(hash(i + float3(0, 0, 1)), hash(i + float3(1, 0, 1)), f.x), mix(hash(i + float3(0, 1, 1)), hash(i + float3(1, 1, 1)), f.x), f.y), f.z);
}

// MARK: 楼、树、路

static float3 stretched(float3 p, constant Stretch &k) {
    float3 d = p - k.base.xyz;
    float h = dot(d, k.axis.xyz);
    return k.base.xyz + (d - h * k.axis.xyz) * k.stretch.x + k.axis.xyz * h * k.stretch.y;
}

vertex Lit thingVertex(uint v [[vertex_id]], const device packed_float3 *p [[buffer(0)]], const device packed_float3 *n [[buffer(1)]],
                       const device uchar4 *c [[buffer(2)]], constant World &w [[buffer(3)]], constant Stretch &k [[buffer(4)]]) {
    Lit o;
    float3 m = float3(n[v]), q = stretched(float3(p[v]), k);
    float along = dot(m, k.axis.xyz);
    o.p = q;
    o.n = (m - along * k.axis.xyz) * k.stretch.y + k.axis.xyz * along * k.stretch.x;
    o.s = (w.toSun * float4(q, 1)).xyz;
    o.at = w.view * float4(q, 1);
    o.color = float4(c[v]) / 255;
    o.inside = 0;
    o.lift = k.lift;
    o.reach = k.reach;
    return o;
}

fragment float4 thingFragment(Lit i [[stage_in]], constant World &w [[buffer(3)]], depth2d<float> map [[texture(0)]]) {
    if (length(i.p.xy) > i.reach) discard_fragment();
    return float4(lit(map, w, min(i.color.rgb * i.lift, 1.), normalize(i.n), i.p, i.s, i.color.a), 1);
}

vertex float4 shadowVertex(uint v [[vertex_id]], const device packed_float3 *p [[buffer(0)]], constant World &w [[buffer(3)]], constant Stretch &k [[buffer(4)]]) {
    return w.toSun * float4(stretched(float3(p[v]), k), 1);
}

// MARK: 地和海

constant int SIDE = 150;

static float heightOf(float f) {
    float t = clamp((.34 - f) / .62, 0., 1.);
    return -.42 * t * t * (3 - 2 * t) - .5 * clamp((-.28 - f) / 1.2, 0., 1.);
}

vertex Lit groundVertex(uint v [[vertex_id]], const device float *old [[buffer(0)]], const device float *now [[buffer(1)]], constant World &w [[buffer(3)]],
                        const device packed_float3 *before [[buffer(5)]], const device packed_float3 *after [[buffer(6)]]) {
    int i = int(v) % SIDE, j = int(v) / SIDE;
    float unit = w.span * 2 / (SIDE - 1);
    auto inside = [&](int a, int b) {
        int k = clamp(b, 0, SIDE - 1) * SIDE + clamp(a, 0, SIDE - 1);
        return mix(old[k], now[k], w.grown);
    };
    Lit o;
    float f = inside(i, j);
    float3 q = float3(i * unit - w.span, j * unit - w.span, heightOf(f));
    o.n = float3((heightOf(inside(i - 1, j)) - heightOf(inside(i + 1, j))) / (2 * unit), (heightOf(inside(i, j - 1)) - heightOf(inside(i, j + 1))) / (2 * unit), 1);
    if (w.level > -8) { q.z = w.level; o.n = float3(0, 0, 1); }
    o.p = q;
    o.s = (w.toSun * float4(q, 1)).xyz;
    o.at = w.view * float4(q, 1);
    o.color = float4(mix(float3(before[v]), float3(after[v]), w.grown), 0);
    o.inside = f;
    o.lift = 1;
    o.reach = 0;
    return o;
}

fragment float4 groundFragment(Lit i [[stage_in]], constant World &w [[buffer(3)]], constant Paint &paint [[buffer(5)]], depth2d<float> map [[texture(0)]]) {
    if (i.inside < -.62) discard_fragment();
    float patchy = soft(i.p * 1.1) * .6 + soft(i.p * 3.7) * .4;
    float3 grass = mix(i.color.rgb * .93, min(i.color.rgb * 1.08, 1.), smoothstep(.35, .65, patchy));
    float3 sand = mix(paint.sand[0].rgb, paint.sand[1].rgb, soft(i.p * 6));
    sand = mix(sand, sand * float3(1.12, .93, .92), w.night);
    float edge = i.inside + (patchy - .5) * .16;
    float3 c = mix(sand, grass, smoothstep(.30, .345, edge));
    c = mix(c, c * .86, smoothstep(.05, 0., i.inside));
    c = mix(paint.deep.rgb, c, smoothstep(-.75, -.12, i.inside));
    return float4(lit(map, w, c, normalize(i.n), i.p, i.s, 0), 1);
}

fragment float4 waterFragment(Lit i [[stage_in]], constant World &w [[buffer(3)]], constant Paint &paint [[buffer(5)]], depth2d<float> map [[texture(0)]]) {
    float off = .02 - i.inside;
    float wob = soft(i.p * 2.2 + w.time * .12) - .5;
    float3 c = mix(mix(paint.day[0].rgb, paint.dark[0].rgb, w.night), mix(paint.day[1].rgb, paint.dark[1].rgb, w.night), smoothstep(0., .95, off));
    c = mix(c, mix(paint.day[2].rgb, paint.dark[2].rgb, w.night), smoothstep(.8, 2.6, off));
    c = mix(c, c * float3(1.12, .82, .86) + float3(.16, .05, .02), w.warm * (1 - w.night));
    // 岸边一圈白，再有几圈往外荡开的细浪
    float foam = smoothstep(.17, .11, off + wob * .12);
    float ring = abs(fract(off * 1.55 - w.time * .16 + wob * .35) - .5);
    foam = max(foam, smoothstep(.055, .02, ring) * smoothstep(1.7, .25, off) * smoothstep(.12, .3, off) * .62);
    float glint = smoothstep(.80, .95, soft(i.p * float3(4, 13, 9) + float3(w.time * .35, -w.time * .5, w.time * .1))) * .8;
    c *= mix(.80, 1., shadowAt(map, w, i.s, 0));
    c += glint * mix(float3(.30), float3(.22, .26, .5), w.night) * smoothstep(.2, .8, off);
    c = mix(c, mix(float3(1), float3(.62, .76, 1), w.night), foam * mix(1., .8, w.night));
    float a = (1 - smoothstep(w.sea * .34, w.sea * .93, off + wob * .5)) * mix(1., .96, w.night);
    a = max(a * smoothstep(-.05, .1, off + .1), foam * a);
    return float4(min(c, 1.) * a, a);
}

// MARK: 灯

struct Glow {
    float4 at [[position]];
    float2 v;
    float3 color;
    float flatly [[flat]];
};

struct Lamp { float4 at, tint; };

// 每盏灯画两次：先是落在地上的一片，再是窗前的一团
vertex Glow glowVertex(uint v [[vertex_id]], uint n [[instance_id]], const device Lamp *lamps [[buffer(0)]], constant World &w [[buffer(3)]], constant uint &count [[buffer(4)]]) {
    bool flatly = n < count;
    Lamp lamp = lamps[n % count];
    float2 corner = float2(v & 1, v >> 1) * 2 - 1;
    float s = lamp.at.w * (flatly ? .95 : .42);
    float3 middle = flatly ? float3(lamp.at.xy, .05) : lamp.at.xyz;
    float3 a = flatly ? float3(1, 0, 0) : w.right.xyz, b = flatly ? float3(0, 1, 0) : w.up.xyz;
    Glow o;
    o.at = w.view * float4(middle + (a * corner.x + b * corner.y) * s, 1);
    if (!flatly) o.at.z -= .0012 * o.at.w;
    o.v = corner;
    o.color = lamp.tint.rgb;
    o.flatly = flatly;
    return o;
}

fragment float4 glowFragment(Glow i [[stage_in]], constant World &w [[buffer(3)]]) {
    float d = max(0., 1 - length(i.v));
    return float4(i.color * (i.flatly > 0 ? d * d * .42 : d * d * d * .85) * w.night * w.glow, 0);
}

// MARK: 天

vertex float4 skyVertex(uint v [[vertex_id]]) { return float4(float2(v & 1, v >> 1) * 4 - 1, 1, 1); }

fragment float4 skyFragment(float4 at [[position]], constant World &w [[buffer(3)]]) {
    float2 u = at.xy / w.size;
    auto ramp = [&](float3 a, float3 b, float3 c, float middle) { return u.y < middle ? mix(a, b, u.y / middle) : mix(b, c, (u.y - middle) / (1 - middle)); };
    float3 c = mix(float3(.039, .047, .118), float3(.090, .106, .271), u.y);
    float low = length((u - float2(.62, 1)) / float2(.9, .6));
    c = mix(c, low < .45 ? mix(float3(.227, .165, .400), float3(.110, .114, .290), low / .45) : float3(.110, .114, .290), low < .45 ? 1. : max(0., 1 - (low - .45) / .55));
    c = mix(c, ramp(float3(.431, .765, 1), float3(.663, .867, 1), float3(1, .902, .812), .48), 1 - w.night);
    c = mix(c, ramp(float3(.357, .357, .710), float3(.898, .541, .659), float3(1, .753, .541), .52), w.warm * (1 - w.night * .6));
    if (w.night > .05) {
        // 一格里最多一颗星，越往下越少
        float2 g = at.xy / w.size.x * 15;
        float3 cell = float3(floor(g), 3);
        float2 off = fract(g) - .5 - (float2(hash(cell + 11), hash(cell + 23)) - .5) * .8;
        float bright = hash(cell + 5), k = hash(cell + 41);
        if (bright > .55) {
            float r = (.4 + k * 1.1) * 15 / 402;
            c += smoothstep(r, r * .35, length(off)) * w.night * (.35 + .45 * abs(sin(w.time * .5 + k * 6))) * max(0., 1 - u.y / .8 * .6) * (1 - smoothstep(.75, .85, u.y));
        }
    }
    return float4(min(c, 1.), 1);
}
