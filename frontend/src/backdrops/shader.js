export const VERTEX = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

// 黎明前的山顶：天空、雾、星、太阳（以及第二团光）和五层山脊，全部由噪声算出。
export const FRAGMENT = `
precision highp float;
uniform vec2 r;
uniform float t, dawn, meet, energy, dim, side;

float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y);
}
float fbm(vec2 p){
  float v=0., a=.5;
  for(int i=0;i<5;i++){ v+=a*noise(p); p=p*2.03+vec2(17.1,9.2); a*=.5; }
  return v;
}

const float HORIZON=.27;

float light(vec2 p, vec2 c, float spread){
  vec2 d=(p-c)*vec2(.62,1.25);
  return exp(-length(d)*spread);
}

void main(){
  vec2 uv=gl_FragCoord.xy/r;
  float asp=r.x/r.y;
  vec2 p=vec2((uv.x-.5)*asp, uv.y);
  float d=smoothstep(0.,1.,dawn);

  // 宽屏时太阳偏右，把左边留给文字
  float mid=asp>1.2 ? asp*side : 0.;
  float gap=meet>0. ? mix(asp>1.2 ? asp*.13 : asp*.38, .030, smoothstep(0.,1.,meet)) : 0.;
  float height=mix(HORIZON-.10, HORIZON+.20, d);
  vec2 a=vec2(mid-gap, height);
  vec2 b=vec2(mid+gap, height-.012*(1.-meet));
  float second=smoothstep(0.,.25,meet);

  // 天空
  vec3 top=mix(vec3(.010,.017,.030), vec3(.020,.105,.165), d);
  vec3 low=mix(vec3(.028,.070,.100), vec3(.16,.215,.235), d);
  float fall=exp(-max(uv.y-HORIZON,0.)*mix(4.6,3.0,d));
  vec3 col=mix(top,low,fall);

  // 星
  vec2 g=p*90.; vec2 cell=floor(g);
  float seed=hash(cell);
  vec2 off=vec2(hash(cell+3.1),hash(cell+7.7))-.5;
  float star=smoothstep(.13,0.,length(fract(g)-.5-off*.6))*step(.972,seed);
  star*=.55+.45*sin(t*.7+seed*400.);
  col+=star*vec3(.75,.85,.95)*max(0.,1.-dawn*2.4)*smoothstep(.36,.8,uv.y);

  // 光从地平线后面漫上来
  float spread=mix(4.4,3.7,d)-energy*.5;
  vec3 warm=mix(vec3(.85,.34,.13), vec3(1.,.47,.17), d);
  float power=mix(.42,.80,d)/(1.+.55*second*smoothstep(.3,1.,meet))+energy*.22;
  float ga=light(p,a,spread), gb=light(p,b,spread)*second;
  col+=warm*(ga+gb)*power;
  col+=vec3(1.,.80,.52)*(pow(ga,3.2)+pow(gb,3.2))*(.30+.30*d+energy*.3);

  // 高空的薄云，被光照亮的一侧更暖
  float cloud=fbm(vec2(p.x*1.5+t*.008, uv.y*7.5-t*.004));
  cloud=smoothstep(.48,.86,cloud)*smoothstep(HORIZON,.5,uv.y)*smoothstep(1.02,.5,uv.y);
  col+=cloud*(warm*(ga+gb)*.55+vec3(.02,.035,.045))*(.4+d*.8);

  // 日轮
  vec3 air=col;
  float disc=smoothstep(.0505,.0480,length(p-a))*(.8+.5*d)+second*smoothstep(.0505,.0480,length(p-b));
  col+=vec3(1.9,1.25,.72)*disc*(1.-.94*smoothstep(0.,.6,dim));

  // 山脊，从远到近
  float lit=clamp(ga+gb,0.,1.);
  for(int i=0;i<5;i++){
    float k=float(i)/4.;
    float base=mix(HORIZON+.012, .045, pow(k,.85));
    float freq=mix(3.4,1.5,k);
    float amp=mix(.10,.23,k);
    float ridge=base+(fbm(vec2(p.x*freq+float(i)*13.7+t*.0015*(1.+k), float(i)*5.3))-.47)*amp;
    float inside=smoothstep(ridge+.0016, ridge-.0016, uv.y);
    vec3 rock=mix(mix(air*.52,vec3(.020,.036,.046),.45), vec3(.006,.011,.016), pow(k,.7));
    float depth=clamp((ridge-uv.y)/.11,0.,1.);
    float fog=fbm(vec2(p.x*2.2-t*.018*(1.+k), uv.y*9.+float(i)*4.));
    vec3 mist=mix(vec3(.030,.058,.074), warm*.62+vec3(.05,.07,.08), d*.75*lit+.10*lit);
    rock=mix(rock, mist, depth*fog*(1.-k)*(.75+.45*d));
    // 迎光的山脊边缘
    rock+=warm*lit*smoothstep(.007,0.,ridge-uv.y)*(1.-k)*(.18+.5*d);
    col=mix(col,rock,inside);
  }

  col*=mix(1.,.30,dim);
  col=1.-exp(-col*1.25);
  col+=(hash(gl_FragCoord.xy+fract(t)*61.)-.5)*.016;
  gl_FragColor=vec4(col,1.);
}`;
