// Ink + cel renderer, geometry builders and hero models.
import * as T from 'three';

/* ---------- colour helpers: everything is authored and shaded in display space ---------- */
export const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
export const v3 = h => new T.Vector3(...hex(h));

/* ---------- material ids stored in vertex colour alpha ---------- */
export const M = { plain: 0, paint: 1, glass: 2, leaf: 3, brick: 4, tile: 5, glow: 6, metal: 7, blinkL: 8, blinkR: 9, brake: 10, plaster: 11, rock: 12, car: 13, gloss: 14, line: 15, copR: 16, copB: 17 };

/* ---------- tileable painted noise: R broad blotches, G fine speckle, B brush strokes, A mid ---------- */
export function noiseTexture(size = 512) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const layer = (nx, ny) => {
    const g = new Float32Array(nx * ny).map(rnd);
    return (x, y) => {
      const fx = x * nx, fy = y * ny, x0 = Math.floor(fx), y0 = Math.floor(fy);
      let tx = fx - x0, ty = fy - y0; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const a = g[(y0 % ny) * nx + x0 % nx], b = g[(y0 % ny) * nx + (x0 + 1) % nx], c = g[((y0 + 1) % ny) * nx + x0 % nx], d = g[((y0 + 1) % ny) * nx + (x0 + 1) % nx];
      return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    };
  };
  const fbm = (...ls) => (x, y) => { let s = 0, w = 0, k = 1; for (const l of ls) { s += l(x, y) * k; w += k; k *= .55; } return s / w; };
  const ch = [fbm(layer(5, 5), layer(11, 11), layer(23, 23), layer(60, 60)), fbm(layer(48, 48), layer(110, 110), layer(200, 200)), fbm(layer(90, 9), layer(170, 22), layer(40, 6)), fbm(layer(14, 14), layer(31, 31), layer(70, 70))];
  const data = new Uint8Array(size * size * 4);
  ch.forEach((f, c) => {
    const buf = new Float32Array(size * size); let mn = 1, mx = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const v = buf[y * size + x] = f(x / size, y / size); if (v < mn) mn = v; if (v > mx) mx = v; }
    for (let i = 0; i < buf.length; i++) data[i * 4 + c] = 255 * (buf[i] - mn) / (mx - mn);
  });
  const t = new T.DataTexture(data, size, size, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function markingTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(128, 20); g.lineTo(196, 215); g.lineTo(147, 215); g.lineTo(147, 492); g.lineTo(109, 492); g.lineTo(109, 215); g.lineTo(60, 215); g.fill();
  g.save(); g.translate(384, 492); g.scale(1, 4.6); g.font = '900 88px Impact, "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.fillText('FAST', 0, 0, 220); g.restore();
  const t = new T.CanvasTexture(c); t.anisotropy = 8; return t;
}

/* ---------- shared uniforms ---------- */
export const U = {
  uNoise: { value: null }, uMark: { value: null }, uShadow: { value: null }, uShadowM: { value: new T.Matrix4() },
  uSun: { value: new T.Vector3(-.52, .8, .34).normalize() }, uTime: { value: 0 }, uS: { value: 0 }, uBend: { value: new T.Vector2() },
  uSunC: { value: new T.Vector3(1.06, 1.03, .96) }, uShadeC: { value: new T.Vector3(.46, .45, .66) },
  uFog: { value: new T.Vector3(.7, .84, .92) }, uSkyT: { value: new T.Vector3(.25, .55, .8) }, uHill: { value: new T.Vector3(.4, .6, .5) },
  uEdge: { value: -9999 }, uZA: { value: 0 }, uZB: { value: 0 }, uRes: { value: new T.Vector2(1, 1) },
  uGA: { value: new T.Vector3() }, uGA2: { value: new T.Vector3() }, uGB: { value: new T.Vector3() }, uGB2: { value: new T.Vector3() },
  uAmpA: { value: 0 }, uAmpB: { value: 0 }, uTwoWay: { value: 0 }, uBlink: { value: 0 }, uHell: { value: 0 }, uD: { value: 0 }, uTr: { value: new T.Vector4() }, uHead: { value: 0 }, uMtn: { value: 0 }, uBig: { value: 0 }, uCurv: { value: 0 }, uRv: { value: new T.Vector4() }, uH0: { value: 0 }, uGap: { value: [-999, -999, -999, -999, -999] }
};

const COMMON = /* glsl */`
precision highp float; precision highp sampler2D;
uniform sampler2D uNoise,uShadow,uMark; uniform mat4 uShadowM; uniform vec3 uSun,uSunC,uShadeC,uFog; uniform float uTime,uS,uBlink;
layout(location=0) out vec4 oCol; layout(location=1) out vec4 oGeo;
vec2 octa(vec3 n){ n/=abs(n.x)+abs(n.y)+abs(n.z); return n.z>=0.?n.xy:(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.); }
float shadowAt(vec3 w,vec3 n){
  vec3 p=(uShadowM*vec4(w+n*.09,1.)).xyz; if(p.x<.005||p.x>.995||p.y<.005||p.y>.995||p.z>1.) return 1.;
  vec2 wob=(texture(uNoise,vec2(w.x,uS-w.z)*.125).ga-.5)*.0011; p.xy+=wob; float z=p.z-.0012; vec2 e=vec2(.0003,-.0003);
  float s=step(z,texture(uShadow,p.xy+e.xx).r)+step(z,texture(uShadow,p.xy+e.xy).r)+step(z,texture(uShadow,p.xy+e.yx).r)+step(z,texture(uShadow,p.xy+e.yy).r);
  float f=smoothstep(.0,.06,min(min(p.x,1.-p.x),min(p.y,1.-p.y)));
  return mix(1.,smoothstep(.2,.8,s*.25),f);
}
vec3 fogged(vec3 c,float d){ float f=1.-exp(-pow(d/250.,2.2)); return mix(c,uFog,f); }
`;

/* ---------- duel track: the centreline bends as a function of distance (mirrored in duel.js) ---------- */
const TRK = `uniform float uHell,uD,uMtn,uCurv,uBig,uH0,uGap[5]; uniform vec4 uTr,uRv;
float RC(float d){ return smoothstep(40.,200.,d)*(22.*sin(d*.0131+uRv.x)+9.*sin(d*.027+uRv.y)+uCurv*4.6*sin(d*.043+uRv.z)+uBig*6.*sin(d*.034+uRv.w)); }
float CR(float d){ if(d<200.||d>3480.) return 0.; float m=mod(d,260.); return m<70.?10.*pow(m/70.,1.9):10.*(1.-smoothstep(70.,132.,m)); }
float RH(float d){ float L=mix(3000.,3640.,uBig), m=sin(clamp(d,0.,L)*3.14159265/L); return smoothstep(40.,200.,d)*(14.*sin(d*.0105+uRv.z)+mix(4.5,2.2,uBig)*sin(d*.029+uRv.w))+mix(55.,170.,uBig)*m*m+uBig*CR(d); }
float RG(float d){ float g=0.; for(int i=0;i<5;i++) g=max(g,smoothstep(16.,11.,abs(d-uGap[i]))); return g; }
float RP(float x,float d){ float u=max(0.,abs(x)-8.5), S=clamp(2.2*sin(d*.0045+uRv.x),-1.,1.), f=(x>0.?1.:-1.)*S, n=.75+.3*sin(d*.071+x*.05)+.22*sin(d*.19-x*.11), m=u*.95*n;
  return (f>0.?f*mix(70.,140.,uBig)*(1.-exp(-m/mix(70.,140.,uBig))):f*mix(60.,150.,uBig)*(1.-exp(-m/mix(60.,150.,uBig))))-26.*RG(d)-.35*smoothstep(9.,6.5,abs(x)); }
float TC(float d){ return uMtn>.5||uCurv>.5?RC(d):smoothstep(60.,220.,d)*(13.*sin(d*.02244+uTr.x)+4.*sin(d*.03307+uTr.y)); }
float TX(float z){ if(uHell<.5&&uMtn<.5&&uCurv<.5) return 0.; float d=uD-z; return TC(d)-uTr.z-uTr.w*(d-uD); }
float TY(float z){ return uMtn>.5?RH(uD-z)-uH0:0.; }
`;
/* ---------- object material ---------- */
const VS = TRK + /* glsl */`
attribute vec4 acol; attribute vec3 wh;
#ifdef USE_INSTANCING
attribute vec3 itint;
#endif
uniform vec3 uTint; uniform float uRoll,uRig; uniform vec2 uBend;
varying vec3 vW,vN,vO,vON; varying vec4 vC; varying vec3 vT; varying float vD;
void main(){
  vec3 p=position,n=normal;
  if(wh.z>.5){ float c=cos(uRoll),s=sin(uRoll); vec2 q=p.yz-wh.xy; p.yz=wh.xy+vec2(c*q.x-s*q.y,s*q.x+c*q.y); n.yz=vec2(c*n.y-s*n.z,s*n.y+c*n.z); }
  vO=p; vON=n; vC=acol; vT=uTint; vec4 w=vec4(p,1.);
  #ifdef USE_INSTANCING
  w=instanceMatrix*w; n=mat3(instanceMatrix)*n; vT=itint;
  #endif
  w=modelMatrix*w; n=mat3(modelMatrix)*n; vW=w.xyz; vN=n; float zz=uRig>-900.?uRig:w.z;
  float d=max(0.,-w.z); w.x+=uBend.x*d*d+TX(zz); w.y+=uBend.y*d*d+TY(zz);
  vec4 v=viewMatrix*w; vD=-v.z; gl_Position=projectionMatrix*v;
}`;
const FS = COMMON + /* glsl */`
uniform float uBL,uBR,uBrake,uInk; varying vec3 vW,vN,vO,vON; varying vec4 vC; varying vec3 vT; varying float vD;
void main(){
  int m=int(vC.a*255.+.5); vec3 N=normalize(vN), b=vC.rgb; float ink=uInk;
  vec3 an=abs(vON); vec2 uv=an.y>max(an.x,an.z)?vO.xz:(an.x>an.z?vO.zy:vO.xy);
  vec4 ns=texture(uNoise,uv*(m==13||m==1||m==2?.22:.13));
  float rough=.16, gloss=0.;
  if(m==1){ b*=vT; gloss=1.; rough=.06; }
  else if(m==13){ gloss=.7; rough=.06; if(max(b.r,max(b.g,b.b))<.36&&an.y<.93&&vO.y>.95) m=2; }
  else if(m==14){ gloss=.85; rough=.05; }
  else if(m==3){ b*=vT; rough=.95; ns=texture(uNoise,uv*.3); ns.g=mix(ns.a,ns.g,.45); }
  else if(m==4||m==11) b*=vT;
  else if(m==7) gloss=1.;
  else if(m==12) rough=.7;
  if(m==4){ vec2 q=uv/vec2(.52,.2); q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q); vec2 id=floor(q);
    float h=fract(sin(dot(id,vec2(12.99,78.23)))*43758.5); float fade=1.-smoothstep(14.,46.,vD);
    b*=1.+(h-.5)*.16*fade; b=mix(b,b*.72,fade*.75*max(step(f.y,.12),step(f.x,.06))*step(.35,ns.a)); }
  if(m==5){ vec2 q=uv/vec2(.6,.36); q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q); float fade=1.-smoothstep(20.,60.,vD); b*=1.-.32*fade*max(step(f.y,.14),step(f.x,.07)); }
  // painted blotches
  float paint=floor(ns.r*5.)/4.-.45; b*=1.+paint*(m==3?.18:m==1||m>=13||m==2?.03:.1);
  b*=1.+(ns.b-.5)*(m==1||m>=13||m==2?.02:.08);
  float sh=shadowAt(vW,N); float ndl=dot(N,uSun);
  float lit=smoothstep(-.03,.03,ndl-.1+(ns.g-.5)*rough)*sh;
  vec3 sc=b*uShadeC; if(m==3){ float warm=step(vT.g+.04,vT.r); sc=mix(b*vec3(.42,.6,.42)*mix(vec3(1.),uShadeC*2.,.35),vec3(vT.r*.74,vT.g*.42,vT.b*.62+.12),warm); b=mix(b,mix(b,vec3(1.,.9,.7),.3),warm); }
  vec3 c=mix(sc,b*uSunC,lit);
  vec3 V=normalize(cameraPosition-vW), R=reflect(-V,N);
  if(m==3){ float hi=smoothstep(-.03,.03,ndl-.74+(ns.g-.5)*1.1)*sh; c=mix(c,min(b*1.28+vec3(.09,.09,0.),1.),hi*.75); float lo=smoothstep(-.03,.03,-N.y-.35+(ns.g-.5)*.9); c*=1.-.22*lo; }
  if(gloss>0.){ float r=smoothstep(.0,.04,R.y-.3+(ns.a-.5)*.12)*smoothstep(.0,.04,.66-R.y); c+=(vec3(.17,.2,.24)*r*gloss)*(.35+.65*lit);
    float sp=smoothstep(.955,.965,dot(R,uSun))*lit; c=mix(c,vec3(1.),sp*.9*gloss); }
  if(m==2){ vec3 g=vec3(.13,.2,.31); float k=fract((uv.x*.8+uv.y)*.55+.15); float st=step(.62,k)*step(k,.86)+step(.91,k)*step(k,.95);
    g=mix(g,vec3(.42,.62,.74),st*.75); g=mix(g*.72,g,lit); c=g; }
  if(m==6) c=vC.rgb*1.08; if(m==15){ if(ns.a*.6+ns.g*.4<.3) discard; c=mix(b*uShadeC*1.25,b*uSunC,sh); }
  if(m==8||m==9){ float on=(m==8?uBL:uBR)*uBlink; c=mix(vec3(.55,.24,.05),vec3(1.,.72,.12),on); }
  if(m==10) c=mix(vec3(.55,.05,.09),vec3(1.,.2,.16),uBrake);
  if(m==16||m==17){ float on=step(.5,fract(uTime*2.6+(m==17?.5:0.))); c=m==16?mix(vec3(.4,.05,.09),vec3(1.,.25,.2),on):mix(vec3(.06,.1,.42),vec3(.3,.6,1.),on); }
  oCol=vec4(fogged(c,vD),1.); oGeo=vec4(octa(N),1./vD,ink*(1.-smoothstep(120.,260.,vD)));
}`;
export function objMat(own = {}) {
  return new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: VS, fragmentShader: FS, side: T.DoubleSide, uniforms: { ...U, uTint: { value: new T.Vector3(1, 1, 1) }, uRoll: { value: 0 }, uRig: { value: -999 }, uBL: { value: 0 }, uBR: { value: 0 }, uBrake: { value: 0 }, uInk: { value: 1 }, ...own } });
}

/* ---------- ground (road, pavement, land, water) ---------- */
const GVS = TRK + /* glsl */`
uniform vec2 uBend; uniform float uS,uEdge,uAmpA,uAmpB; varying vec3 vW,vN; varying float vD,vH;
float H(vec2 p){ if(uMtn>.5) return RP(p.x,uD-p.y); float e=uEdge-p.y; float a=(e>0.?uAmpB:uAmpA)*smoothstep(0.,60.,abs(e)); float z=mod(uS-p.y,2000.)*.0031415927; float x=abs(p.x);
  return a*smoothstep(13.,60.,x)*(1.+.55*sin(z*17.+p.x*.05)+.45*sin(z*41.-p.x*.09)); }
void main(){ vec4 w=modelMatrix*vec4(position,1.); vN=vec3(0.,1.,0.);
  #ifdef LAND
  w.y+=H(w.xz); vN=normalize(vec3(H(w.xz-vec2(1.,0.))-H(w.xz+vec2(1.,0.)),2.,H(w.xz-vec2(0.,1.))-H(w.xz+vec2(0.,1.))));
  #endif
  #ifndef LAND
  vN=normalize(normal);
  #endif
  vW=w.xyz; float d=max(0.,-w.z); w.x+=uBend.x*d*d+TX(w.z); w.y+=uBend.y*d*d;
  #ifndef WATER
  w.y+=TY(vW.z);
  #endif
  vH=uMtn>.5?RH(uD-vW.z)+vW.y:0.; vec4 v=viewMatrix*w; vD=-v.z; gl_Position=projectionMatrix*v; }`;
const GFS = COMMON + /* glsl */`
uniform float uEdge,uZA,uZB,uTwoWay,uHell,uD; uniform vec3 uGA,uGA2,uGB,uGB2; uniform float uMtn,uBig,uGap[5]; varying vec3 vW,vN; varying float vD,vH;
void main(){
  float wz=mod(uS-vW.z,2000.); vec2 p=vec2(vW.x,wz); bool B=vW.z<uEdge; float zone=B?uZB:uZA; vec3 N=normalize(vN); vec3 b; float ink=1.; float rough=.0; float k; float em=0.; vec3 hot=vec3(0.);
  vec4 n1=texture(uNoise,p*vec2(.045,.02)), n2=texture(uNoise,p*.05), n3=texture(uNoise,p*.25);
#ifdef ROAD
  b=vec3(.475,.462,.475); float n5=texture(uNoise,p*vec2(.02,.014)).r;
  b=mix(b,vec3(.525,.5,.49),smoothstep(.55,.57,n5+(n3.a-.5)*.05)*.75); b=mix(b,vec3(.415,.41,.43),smoothstep(.6,.615,1.-n5+(n3.a-.5)*.05)*.75);
  b=mix(b,b*1.07,smoothstep(.6,.62,n2.a)*.7); b*=1.+(n3.g-.5)*.045;
  float lx=mod(p.x+7.,3.5);
  b*=1.-.42*smoothstep(6.7,7.9,abs(p.x)+(texture(uNoise,p*vec2(.5,.09)).b-.5)*1.2);
  float wear=step(.27,n3.a*.55+texture(uNoise,p*vec2(.5,.25)).r*.5); float l=0.; float ax=abs(p.x);
  float dash=step(fract(wz/8.),.44); float ld=min(abs(ax-3.5),1e3); l=max(l,step(ld,.075)*dash);
  if(uTwoWay>.5) l=max(l,step(abs(ax-.17),.07)); else l=max(l,step(ax,.075)*dash);
  l=max(l,step(abs(ax-7.05),.075));
  { float gx=4.1*sin(wz*.0157079633)+1.5*sin(wz*.0408407045+1.), on=smoothstep(-.35,-.2,sin(wz*.0094247780+.6)); if(uHell<.5&&uTwoWay<.5){ float e=abs(p.x-gx)+(n3.a-.5)*.22, hole=step(.3+.18*(1.-on),n2.a*.6+n3.a*.4)*step(.24,n3.r*.5+texture(uNoise,p*.12).a*.5); b=mix(b,vec3(.66,.24,.43),step(e,.72)*hole*step(.01,on)*.93); } }
  float cell=floor(wz/50.), v=fract(wz/50.)*50.; float lane=floor((p.x+7.)/3.5); float want=mod(cell*3.+1.,4.);
  if(ax<7.&&abs(lane-want)<.5&&v<7.){ float u=(lx-.55)/2.4; if(u>0.&&u<1.){ bool opp=uTwoWay>.5&&p.x>0.; float vv=opp?1.-v/7.:v/7.; float uu=opp?1.-u:u; l=max(l,step(.5,texture(uMark,vec2(uu*.5+(mod(cell,3.)>1.5?.5:0.),vv)).r)); } }
  if(zone<.5){ float cw=mod(wz,400.); if(cw<3.4&&ax<6.8) l=max(l,step(fract(p.x*.72),.5)); }
  b=mix(b,vec3(.83,.82,.76),l*wear*.9); ink=.0;
  if(uMtn>.5){ float dd=uD-vW.z; for(int i=0;i<5;i++) if(abs(dd-uGap[i])<11.+(n3.a-.5)*1.6) discard; if(ax>6.5+(n3.a-.5)*.9) discard; ink=.55;
    b=mix(vec3(.6,.47,.36),vec3(.68,.55,.42),smoothstep(.5,.52,n5+(n3.a-.5)*.08)); b=mix(b,vec3(.5,.39,.32),smoothstep(.62,.64,n2.a)*.7); float rut=min(abs(abs(p.x)-1.15),abs(abs(p.x-.7)-2.9)); b*=1.-.2*step(rut+(n3.a-.5)*.5,.26); b=mix(b,vec3(.76,.68,.57),step(.74,n3.a)*.7); b*=1.-.22*smoothstep(4.8,6.3,ax+(n3.a-.5)*1.4); b*=1.+(texture(uNoise,p*vec2(.4,.07)).b-.5)*.16; }
  if(uHell>.5){ float hw=7.8-4.3*smoothstep(700.,2000.,uD-vW.z)-1.5*smoothstep(2300.,3200.,uD-vW.z), ed=ax-hw-(n3.a-.5)*.7; if(ed>0.) discard; ink=1.;
    b=mix(vec3(.3,.235,.29),vec3(.4,.3,.35),floor(n1.a*4.)/3.); b=mix(b,b*.72,smoothstep(.6,.62,n2.r+(n3.g-.5)*.16)); b*=1.+(texture(uNoise,p*vec2(.5,.06)).g-.5)*.2; b=mix(b,vec3(.78,.6,.5),step(ax,.09)*dash*wear*.8);
    float cr=abs(texture(uNoise,p*.055).a-.5); em=max(step(cr,.0075)*step(.42,n2.r),step(-.16,ed)); hot=mix(vec3(1.,.36,.08),vec3(1.,.78,.25),max(step(cr,.003),step(-.06,ed))); b=mix(b,vec3(.5,.2,.16),smoothstep(-.9,-.2,ed)*.8); }
#endif
#ifdef PAVE
  if(zone>4.5) discard; bool wild=zone>.5&&abs(zone-2.)>.5; if(zone>.5&&abs(vW.x)>(wild?9.7:10.)) discard;
  if(wild){ float ax=abs(vW.x); if(ax<8.35) b=mix(vec3(.8,.14,.17),vec3(.86,.84,.79),step(.5,fract(wz/4.))); else if(ax<9.4){ b=vec3(.14,.44,.5); b*=1.-.4*step(fract(wz/.5+vW.x*.3),.07); b*=1.+(floor(n1.a*4.)/3.-.5)*.16; } else b=vec3(.74,.72,.68); b*=1.-.25*step(.62,n3.a); }
  else if(zone<.5){ if(abs(vW.x)<8.05){ b=vec3(.74,.72,.68); k=fract(wz/1.6); b*=1.-.35*step(k,.03); }
    else { vec2 q=vec2(vW.x/1.5,wz/1.05); q.y+=.5*mod(floor(q.x),2.); vec2 f=fract(q),id=floor(q); float h=fract(sin(dot(id,vec2(12.99,78.23)))*43758.5);
      b=mix(vec3(.66,.62,.59),vec3(.57,.545,.56),h); b*=1.+(n3.r-.5)*.18; b=mix(b,b*.62,step(.3,n3.a)*max(step(f.x,.028),step(f.y,.04))*(1.-smoothstep(30.,80.,vD))); } }
  else { b=vec3(.78,.77,.75); b*=1.+(floor(n1.a*4.)/3.-.5)*.14; k=fract(wz/5.); b*=1.-.3*step(k,.012); }
  rough=.1;
#endif
#ifdef LAND
  if(abs(zone-2.)<.5||(zone>4.5&&zone<5.5)) discard;
  vec3 g1=B?uGB:uGA,g2=B?uGB2:uGA2; float t=smoothstep(.49,.51,n2.r+(n3.g-.5)*.25); b=mix(g1,g2,t);
  b*=1.+(texture(uNoise,p*vec2(.3,.3)).a-.5)*.34; b=mix(b,b*vec3(1.16,1.1,.9),smoothstep(.6,.62,n3.a)*.8); b=mix(b,b*.86,smoothstep(.64,.66,1.-n3.a)); 
  b=mix(b,vec3(.6,.53,.45),(1.-smoothstep(9.7,10.4,abs(vW.x)+(n3.a-.5)*1.4))*.8); rough=.5; ink=.7;
  if(uMtn>.5){ float nn=(n3.a-.5); b=mix(g1,g2,t); b*=1.+(texture(uNoise,p*vec2(.3,.3)).a-.5)*.34; float rk=smoothstep(.79,.76,N.y+nn*.16); vec3 rc=mix(vec3(.56,.5,.5),vec3(.44,.4,.44),step(.5,texture(uNoise,vec2(p.x*.02,vH*.09)).a)); b=mix(b,rc,rk); float sn=smoothstep(mix(44.,128.,uBig),mix(45.,129.,uBig),vH+(n2.a-.5)*22.-rk*9.); b=mix(b,vec3(.93,.95,.98),sn); float gd=99.; for(int i=0;i<5;i++) gd=min(gd,abs(uD-vW.z-uGap[i])); float gr=step(gd+nn*2.5,18.6); b=mix(b,vec3(.6,.49,.39),(1.-smoothstep(6.8,7.8,abs(vW.x)+nn*1.4))*.9*(1.-gr)); float st=step(.5,fract(vH*.22+n2.a*1.3)); b=mix(b,mix(vec3(.42,.36,.39),vec3(.55,.47,.46),st)*(1.-.25*step(gd,9.)),gr); }
#endif
#ifdef WATER
  vec2 q=vec2(vW.x,wz); float t=uTime*.03; float a=texture(uNoise,q*vec2(.02,.05)+vec2(t,t*.6)).a, c2=texture(uNoise,q*vec2(.03,.075)-vec2(t*.8,0.)).a;
  b=vec3(.13,.5,.6); b=mix(b,vec3(.1,.42,.55),step(.5,texture(uNoise,q*.01).r)); float w=abs(a-c2); b=mix(b,vec3(.3,.68,.73),step(w,.05)); b=mix(b,vec3(.92,.97,.95),step(w,.014)*step(.5,n1.r)); ink=0.;
  if(uHell>.5){ b=mix(vec3(.93,.3,.07),vec3(1.,.5,.1),step(.5,texture(uNoise,q*.012+t*.3).r)); b=mix(b,vec3(1.,.8,.28),step(w,.05)); b=mix(b,vec3(1.,.95,.62),step(w,.014)); float cr=texture(uNoise,q*vec2(.018,.026)+vec2(t*.15,0.)).a; b=mix(b,vec3(.62,.13,.08),step(.6,cr)); b=mix(b,vec3(.24,.09,.12),step(.635,cr)); em=1.; hot=b; }
#endif
  float sh=shadowAt(vW,N); float lit=smoothstep(-.03,.03,dot(N,uSun)-.2+(n3.g-.5)*rough)*sh;
#ifdef WATER
  lit=1.;
#endif
  vec3 c=mix(b*uShadeC*1.08,b*uSunC,lit); c=mix(c,hot,em);
  oCol=vec4(fogged(c,vD),1.); oGeo=vec4(octa(N),1./vD,ink*(1.-smoothstep(120.,260.,vD)));
}`;
export const groundMat = kind => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: GVS, fragmentShader: GFS, uniforms: U, defines: { [kind]: 1 }, side: T.DoubleSide });

/* ---------- sky with painted clouds and hill silhouettes ---------- */
export const skyMat = () => new T.ShaderMaterial({ glslVersion: T.GLSL3,
  depthWrite: false, depthTest: false, uniforms: { ...U, uInv: { value: new T.Matrix4() }, uCam: { value: new T.Vector3() } },
  vertexShader: `varying vec2 vP; void main(){ vP=position.xy; gl_Position=vec4(position.xy,1.,1.); }`,
  fragmentShader: COMMON + /* glsl */`
  uniform mat4 uInv; uniform float uHell,uHead,uMtn; uniform vec3 uSkyT,uHill; uniform vec2 uBend; varying vec2 vP;
  void main(){ vec4 q=uInv*vec4(vP,1.,1.); vec3 d=normalize(q.xyz/q.w-cameraPosition); float y=d.y-uBend.y*190.; float az=atan(d.x,-d.z)-uBend.x*190.+uHead;
    vec3 c=mix(uFog,uSkyT,smoothstep(0.,.5,y+(texture(uNoise,vec2(y,az)*.6).a-.5)*.09));
    float sd=dot(d,normalize(vec3(uSun.x,uSun.y*.6,-abs(uSun.z)-.5))); c=mix(c,vec3(1.,.98,.86),smoothstep(.9982,.9984,sd)*(1.-uHell)); c=mix(c,vec3(1.,.97,.85),smoothstep(.96,1.,sd)*.35);
    vec2 u=vec2(az*.42+uTime*.0012,y*1.5); float f=texture(uNoise,u*.55).r*.62+texture(uNoise,u*1.9).a*.27+texture(uNoise,u*5.).a*.11;
    float band=smoothstep(.02,.1,y)*(1.-smoothstep(.34,.6,y)); float cl=smoothstep(.565,.572,f*band+ (band-1.)*.2);
    float f2=texture(uNoise,(u+vec2(.018,.05))*.55).r*.62+texture(uNoise,(u+vec2(.006,.02))*1.9).a*.27+texture(uNoise,(u+vec2(.003,.008))*5.).a*.11;
    vec3 cc=mix(vec3(1.,.995,.97),mix(vec3(.72,.8,.92),uFog,.35),smoothstep(-.012,.0,f2-f)); if(uHell>.5) cc=mix(vec3(1.,.5,.22),vec3(.25,.09,.15),smoothstep(-.03,-.018,f2-f)); c=mix(c,cc,cl);
    float h1=.035+.05*texture(uNoise,vec2(az*.35,.3)).r+.012*texture(uNoise,vec2(az*1.4,.7)).a, h2=.008+.04*texture(uNoise,vec2(az*.6,.8)).r; float ink=0.; if(uMtn>.5){ float rg=texture(uNoise,vec2(az*.23,.31)).r*.62+texture(uNoise,vec2(az*.9,.47)).a*.26+texture(uNoise,vec2(az*3.1,.13)).a*.1; h1=.02+.3*max(0.,rg-.22); h2=.0+.1*texture(uNoise,vec2(az*.5,.8)).a; }
    if(y<h1){ c=mix(uHill,uFog,.55)*(1.+(texture(uNoise,vec2(az*2.,y*6.)).b-.5)*.12); if(uMtn>.5){ float sn=smoothstep(.0,.006,y-.085-.05*texture(uNoise,vec2(az*2.6,y*3.)).a); vec3 sw=mix(vec3(.7,.77,.9),vec3(.97,.98,1.),step(.48,texture(uNoise,vec2(az*1.7+y*2.4,y*1.3)).a)); c=mix(c,mix(sw,uFog,.25),sn); } c=mix(c,c*.6,smoothstep(.0028,.0016,h1-y)); }
    if(y<h2){ c=mix(uHill,uFog,.3)*(1.+(texture(uNoise,vec2(az*3.,y*8.)).b-.5)*.14); c=mix(c,c*.5,smoothstep(.003,.0018,h2-y)); }
    oCol=vec4(c,1.); oGeo=vec4(0.,0.,0.,0.); }`
});

/* ---------- smoke puffs ---------- */
export const smokeMat = () => new T.ShaderMaterial({ glslVersion: T.GLSL3,
  uniforms: U, vertexShader: TRK + /* glsl */`
  attribute vec4 isd; uniform vec2 uBend; uniform sampler2D uNoise; varying vec3 vN,vW,vO; varying vec4 vI; varying float vD;
  void main(){ vec3 n=normal; vec4 t=textureLod(uNoise,position.xy*.16+isd.x*vec2(1.,.7)+position.z*.13,0.); vec3 p=position*(1.+(t.a-.5)*.75); vO=position; vI=isd; vN=n+ (t.a-.5)*.8;
   vec4 w=modelMatrix*instanceMatrix*vec4(p,1.); vW=w.xyz; float d=max(0.,-w.z); w.x+=uBend.x*d*d+TX(w.z); w.y+=uBend.y*d*d+TY(w.z); vec4 v=viewMatrix*w; vD=-v.z; gl_Position=projectionMatrix*v; }`,
  fragmentShader: COMMON + /* glsl */`
  uniform vec3 uTint; varying vec3 vN,vW,vO; varying vec4 vI; varying float vD;
  void main(){ vec4 n=texture(uNoise,vO.xy*.3+vI.x+vO.z*.21); if(n.a*.7+n.g*.3<vI.y) discard; vec3 N=normalize(vN); float l=dot(N,uSun)+(n.g-.5)*.5+(n.a-.5)*.9;
   int q=int(vI.z+.5); vec3 hi=vec3(1.,.995,.98), md=vec3(.8,.86,.95), lo=vec3(.55,.62,.8);
   if(q==1){ hi=vec3(.95,.84,.68); md=vec3(.82,.68,.55); lo=vec3(.62,.47,.44); } if(q==2){ hi=vec3(1.,.86,.88); md=vec3(.93,.58,.76); lo=vec3(.5,.36,.72); } if(q==3){ hi=vec3(.95,1.,.94); md=vec3(.45,.86,.9); lo=vec3(.1,.52,.68); } if(q==4){ hi=vec3(1.,.93,.76); md=vec3(.98,.55,.42); lo=vec3(.55,.13,.42); } if(q==5){ hi=vec3(1.,.97,.74); md=vec3(1.,.76,.28); lo=vec3(.8,.36,.16); } if(vI.w>.5){ hi=vec3(1.,.85,.35); md=vec3(1.,.55,.15); lo=vec3(.9,.25,.1); }
   vec3 c=mix(lo,md,smoothstep(-.03,.03,l+.22)); c=mix(c,hi,smoothstep(-.03,.03,l-.28)); oCol=vec4(fogged(c,vD),1.); oGeo=vec4(octa(N),1./vD,.12); }`
});

/* ---------- drifting flecks (petals, dust, spray) ---------- */
export const fleckMat = () => new T.ShaderMaterial({ glslVersion: T.GLSL3,
  side: T.DoubleSide, uniforms: { ...U, uFl: { value: new T.Vector3(1, .7, .75) }, uFlA: { value: 1 } }, vertexShader: /* glsl */`
  attribute vec4 isd; uniform float uTime,uS,uHell; varying float vD,vA;
  void main(){ float z=mod(isd.z*90.+uS*1.0,90.)-78.; vec3 c=vec3((isd.x-.5)*44.+sin(uTime*.8+isd.w*20.)*1.2, .3+mod(isd.y*11.-uTime*(uHell>.5?-2.6:.5),11.), z); float a=uTime*(2.+isd.w*3.)+isd.w*30.;
   vec3 p=position*(.07+.07*isd.w); p.xy=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xy; p.yz=mat2(cos(a*.7),-sin(a*.7),sin(a*.7),cos(a*.7))*p.yz; vec4 v=viewMatrix*vec4(c+p,1.); vD=-v.z; vA=isd.w; gl_Position=projectionMatrix*v; }`,
  fragmentShader: COMMON + `uniform vec3 uFl; uniform float uFlA; varying float vD,vA; void main(){ if(vA>uFlA) discard; oCol=vec4(uFl*(.85+.3*vA),1.); oGeo=vec4(0.,0.,1./vD,0.); }`
});

export const depthMat = () => new T.ShaderMaterial({
  side: T.DoubleSide, uniforms: { uRoll: { value: 0 } },
  vertexShader: `void main(){ vec4 w=vec4(position,1.);
  #ifdef USE_INSTANCING
  w=instanceMatrix*w;
  #endif
  gl_Position=projectionMatrix*viewMatrix*modelMatrix*w; }`, fragmentShader: `void main(){ gl_FragColor=vec4(1.); }`
});

/* ---------- final pass: wobbling ink lines, speed streaks, paper grade ---------- */
export const inkMat = () => new T.ShaderMaterial({
  depthTest: false, depthWrite: false, uniforms: { tC: { value: null }, tG: { value: null }, uNoise: U.uNoise, uRes: U.uRes, uTime: U.uTime, uSpeed: { value: 0 }, uFlash: { value: 0 }, uThick: { value: 1 }, uDim: { value: 0 }, uSlow: { value: 0 } },
  vertexShader: `varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: /* glsl */`precision highp float; uniform sampler2D tC,tG,uNoise; uniform vec2 uRes; uniform float uTime,uSpeed,uFlash,uThick,uDim,uSlow; varying vec2 vU;
  vec3 dec(vec2 e){ vec3 n=vec3(e,1.-abs(e.x)-abs(e.y)); float t=max(-n.z,0.); n.x+=n.x>=0.?-t:t; n.y+=n.y>=0.?-t:t; return normalize(n); }
  float edge(vec2 u,vec2 px){ vec4 c=texture2D(tG,u),a=texture2D(tG,u+vec2(px.x,0.)),b=texture2D(tG,u-vec2(px.x,0.)),d=texture2D(tG,u+vec2(0.,px.y)),e=texture2D(tG,u-vec2(0.,px.y));
    float ink=max(c.a,max(max(a.a,b.a),max(d.a,e.a))); if(ink<.02) return 0.; float w=max(c.b,max(max(a.b,b.b),max(d.b,e.b)));
    float lap=max(abs(a.b+b.b-2.*c.b),abs(d.b+e.b-2.*c.b))/max(w,1e-4); vec3 n=dec(c.rg); float nd=0.; if(c.b>0.){ nd=max(1.-dot(dec(a.rg),dec(b.rg)),1.-dot(dec(d.rg),dec(e.rg))); }
    return max(smoothstep(.035,.09,lap),smoothstep(.3,.62,nd))*ink; }
  void main(){ float asp=uRes.x/uRes.y; vec2 nu=vec2(vU.x*asp,vU.y); vec2 wob=(texture2D(uNoise,nu*1.7+floor(uTime*6.)*.137).ga-.5)*vec2(1.1/uRes.x,1.1/uRes.y)*uThick;
    vec3 c=texture2D(tC,vU).rgb; vec2 px=uThick*(.5+.42*texture2D(uNoise,nu*1.1).a)/uRes; float e=edge(vU+wob,px);
    c=mix(c,c*c*.16+vec3(.035,.025,.06),e*.93);
    vec2 q=(vU-vec2(.5,.56))*vec2(asp,1.); float r=length(q)/length(vec2(asp*.5,.5)); float an=atan(q.y,q.x); float st=texture2D(uNoise,vec2(an*1.9,floor(uTime*18.)*.173)).g; 
    float sl=smoothstep(.78-.14*uSpeed,.8-.14*uSpeed,st)*smoothstep(1.02-.42*uSpeed,1.15,r+(st-.8)*.6)*uSpeed; c=mix(c,vec3(1.),sl*.5);
    float g=texture2D(uNoise,nu*2.3).b-.5; c*=1.+g*.016; c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.02); c=mix(c*vec3(.93,.9,.98),c,smoothstep(.1,.75,dot(c,vec3(.33)))); c*=1.-.3*smoothstep(.3,0.,vU.y)*smoothstep(.25,.6,abs(vU.x-.5)); c=mix(c,c*vec3(.72,.7,.82),smoothstep(.72,1.15,r)*.5);
    c=mix(c,vec3(1.,.97,.9),uFlash); { float l=dot(c,vec3(.3,.59,.11)); c=mix(c,mix(vec3(l),c,.35)*vec3(.82,.95,1.16)*(1.-.45*smoothstep(.45,1.1,r)),uSlow); } c*=1.-uDim; gl_FragColor=vec4(c,1.); }`
});

/* =====================================================================  geometry  */
export class Build {
  constructor() { this.p = []; this.n = []; this.c = []; this.w = []; this.wh = [0, 0, 0]; }
  add(geo, col, mat = 0, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo; const m = o.m || new T.Matrix4().compose(new T.Vector3(...(o.p || [0, 0, 0])), new T.Quaternion().setFromEuler(new T.Euler(...(o.r || [0, 0, 0]))), new T.Vector3(...(o.s || [1, 1, 1])));
    const nm = new T.Matrix3().getNormalMatrix(m), P = g.attributes.position, N = g.attributes.normal, a = new T.Vector3(), ce = new T.Vector3(); let cc = typeof col === 'number' ? hex(col) : null, mm = mat;
    for (let i = 0; i < P.count; i += 3) {
      if (!cc || typeof col === 'function') { ce.set(0, 0, 0); for (let k = 0; k < 3; k++) ce.add(a.fromBufferAttribute(P, i + k)); ce.divideScalar(3).applyMatrix4(m); const r = col(ce.x, ce.y, ce.z); if (Array.isArray(r)) { cc = hex(r[0]); mm = r[1]; } else { cc = hex(r); mm = mat; } }
      for (let k = 0; k < 3; k++) { a.fromBufferAttribute(P, i + k).applyMatrix4(m); this.p.push(a.x, a.y, a.z); a.fromBufferAttribute(N, i + k).applyMatrix3(nm).normalize(); this.n.push(a.x, a.y, a.z); this.c.push(cc[0] * 255, cc[1] * 255, cc[2] * 255, mm); this.w.push(...this.wh); }
    }
    return this;
  }
  box(w, h, d, x, y, z, col, mat = 0, r) { return this.add(new T.BoxGeometry(w, h, d), col, mat, { p: [x, y, z], r }); }
  ell(rx, ry, rz, x, y, z, col, mat = 0, r) { return this.add(new T.SphereGeometry(1, 28, 20), col, mat, { p: [x, y, z], s: [rx, ry, rz], r }); }
  cyl(r1, r2, h, x, y, z, col, mat = 0, r, seg = 16) { return this.add(new T.CylinderGeometry(r1, r2, h, seg), col, mat, { p: [x, y, z], r }); }
  hull(pts, rad, col, mat = 0, o) { return this.add(hull(pts, rad, o), col, mat); }
  geo() {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('acol', new T.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute('wh', new T.Float32BufferAttribute(this.w, 3)); return g;
  }
}
/* smooth body lofted along a curve; rad = [halfWidth, halfHeight] per point, rounded ends, squarish section via pw */
export function hull(pts, rad, { seg = 26, rings = 22, pw = 2, cap = .5, cn = 5 } = {}) {
  const V = pts.map(p => new T.Vector3(...p)), cv = new T.CatmullRomCurve3(V, false, 'centripetal'); const R = rad.map(r => Array.isArray(r) ? r : [r, r]); const cr = (i, k, f) => { const a = R[Math.max(0, i - 1)][k], b = R[i][k], c = R[Math.min(R.length - 1, i + 1)][k], d = R[Math.min(R.length - 1, i + 2)][k]; return Math.max(.004, .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f)); };
  const pos = [], idx = [], up0 = new T.Vector3(0, 1, 0); const rows = [];
  const ring = (t, off, k) => rows.push([t, off, k]);
  for (let i = 0; i < cn; i++) ring(0, -Math.cos(i / cn * Math.PI / 2) * cap, Math.max(.03, Math.sin(i / cn * Math.PI / 2)));
  for (let i = 0; i <= rings; i++) ring(i / rings, 0, 1);
  for (let i = cn - 1; i >= 0; i--) ring(1, Math.cos(i / cn * Math.PI / 2) * cap, Math.max(.03, Math.sin(i / cn * Math.PI / 2)));
  for (const [t, off, k] of rows) {
    const c = cv.getPoint(t), tg = cv.getTangent(t); let up = Math.abs(tg.y) > .92 ? new T.Vector3(0, 0, 1) : up0; const sd = new T.Vector3().crossVectors(tg, up).normalize(), u = new T.Vector3().crossVectors(sd, tg).normalize();
    const f = t * (R.length - 1), i = Math.min(R.length - 2, Math.floor(f)); const w = cr(i, 0, f - i), h = cr(i, 1, f - i); c.addScaledVector(tg, off * Math.min(w, h) * 1.2);
    for (let s = 0; s < seg; s++) { const a = s / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); const q = Math.pow(Math.pow(Math.abs(ca), pw) + Math.pow(Math.abs(sa), pw), -1 / pw); pos.push(c.x + (sd.x * ca * w + u.x * sa * h) * q * k, c.y + (sd.y * ca * w + u.y * sa * h) * q * k, c.z + (sd.z * ca * w + u.z * sa * h) * q * k); }
  }
  for (let r = 0; r < rows.length - 1; r++) for (let s = 0; s < seg; s++) { const a = r * seg + s, b = r * seg + (s + 1) % seg, c = a + seg, d = b + seg; idx.push(a, b, c, b, d, c); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const mid = (Math.floor(rows.length / 2)) * seg, c = cv.getPoint(rows[Math.floor(rows.length / 2)][0]); const p = new T.Vector3().fromArray(pos, mid * 3).sub(c), n = new T.Vector3().fromBufferAttribute(g.attributes.normal, mid); if (p.dot(n) < 0) { const a = g.attributes.normal.array; for (let i = 0; i < a.length; i++) a[i] *= -1; }
  return g;
}

export function decode(o) {
  const by = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer; const p = new Int16Array(by(o.p)), n = new Int8Array(by(o.n)), c = new Uint8Array(by(o.c)), w = o.w ? new Int16Array(by(o.w)) : null, N = p.length / 4;
  const P = new Float32Array(N * 3), Q = new Float32Array(N * 3), W = new Float32Array(N * 3); for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { P[i * 3 + k] = p[i * 4 + k] * o.s; Q[i * 3 + k] = n[i * 4 + k] / 127; if (w) W[i * 3 + k] = k == 2 ? w[i * 4 + 2] / 32000 : w[i * 4 + k] * o.s; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(Q, 3)); g.setAttribute('acol', new T.BufferAttribute(c, 4, true)); g.setAttribute('wh', new T.BufferAttribute(W, 3)); g.setIndex(new T.BufferAttribute(new Uint16Array(by(o.i)), 1)); g.userData.bb = o.bb; return g;
}
export function join(...gs) { // append geometry (non-indexed) - used to add lamps to vehicles
  const L = gs.map(g => g.index ? g.toNonIndexed() : g), out = new T.BufferGeometry(); for (const k of ['position', 'normal', 'acol', 'wh']) { const s = L[0].attributes[k].itemSize, A = L[0].attributes[k].array.constructor, a = new A(L.reduce((n, g) => n + g.attributes[k].array.length, 0)); let o = 0; for (const g of L) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new T.BufferAttribute(a, s, k === 'acol')); } out.userData = gs[0].userData; return out;
}

const DK = 0x26242e, STEEL = 0xb9bcc6;
/* ---------- foliage and town ---------- */
export function treeGeo(seed = 1, planter = false, h = 2.3) {
  let sd = seed * 977; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647; const b = new Build();
  b.hull([[0, -.2, 0], [.06, h * .5, .03], [0, h + .5, 0]], [.2, .13, .17], 0x5b4038, 0, { seg: 12, rings: 8 }); if (planter) b.box(1.7, .1, 1.7, 0, .16, 0, 0x5f4036, 0);
  const blob = (x, y, z, R) => { const g = new T.IcosahedronGeometry(1, 3), p = g.attributes.position, v = new T.Vector3(), q = r() * 9; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + .05 * Math.sin(v.x * 5 + q) + .05 * Math.sin(v.y * 6 + q * 2) + .04 * Math.sin(v.z * 7 + q); p.setXYZ(i, v.x * k, v.y * k * .92, v.z * k); } const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); n.setXYZ(i, v.x, v.y, v.z); } b.add(g, 0xffffff, M.leaf, { p: [x, y, z], s: [R, R, R] }); };
  blob(0, h + 1.95, 0, .95); const n = 6; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r() * .4; blob(Math.cos(a) * 1.02, h + .95 + r() * .4, Math.sin(a) * 1.02, .78 + r() * .22); } blob(.2, h + 1.05, .1, 1.05); return b.geo();
}
export function pineGeo() { const b = new Build(); b.cyl(.14, .24, 1.6, 0, .6, 0, 0x5b4038, 0, 0, 10); for (let i = 0; i < 5; i++) { const R = 1.75 - i * .31, H = 2.0 - i * .16; const g = new T.ConeGeometry(R, H, 26, 4, false), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const x = p.getX(j), y = p.getY(j), z = p.getZ(j), a = Math.atan2(z, x), t = .5 - y / H; const k = 1 + .13 * t * Math.sin(a * 7 + i * 2); p.setXYZ(j, x * k, y - .16 * t * t * (1 + Math.sin(a * 7 + i * 2)), z * k); } b.add(g, 0xffffff, M.leaf, { p: [0, 1.75 + i * 1.12, 0] }); } return b.geo(); }
export function shopGeo(v) { // front faces +z, sits at z<=0
  const b = new Build(), W = [9, 8, 10, 8.5, 9.5, 8][v], F = [3, 2, 3, 4, 2, 3][v], D = 9, fh = 3.05, H = 3.7 + F * fh - fh * .1, tr = 0xece6d8, wall = v % 3 == 1 ? M.plaster : M.brick, dark = 0x2c4253;
  b.box(W, H, D, 0, H / 2, -D / 2, 0xffffff, wall); b.box(W + .16, .35, D + .16, 0, .17, -D / 2, 0x55505c);
  b.box(W + .3, .26, .4, 0, H - .1, .05, tr); b.box(W + .1, .16, .22, 0, 3.72, .06, tr); if (v % 2) for (let x = -W / 2 + .4; x < W / 2; x += .62) b.box(.2, .26, .24, x, H - .34, .1, tr);
  const n = v === 2 ? 4 : 3, dx = W / n; const win = (x, y, z, ry) => { const g = new T.Matrix4().makeRotationY(ry).setPosition(x, y, z), a = (w, h, d, X, Y, Z, c, m) => b.add(new T.BoxGeometry(w, h, d), c, m, { m: g.clone().multiply(new T.Matrix4().makeTranslation(X, Y, Z)) }); a(1.36, 1.86, .12, 0, 0, .03, tr, 0); a(1.08, 1.58, .06, 0, 0, .08, dark, M.glass); a(1.1, .07, .08, 0, .05, .1, tr, 0); a(1.62, .15, .32, 0, -.98, .12, tr, 0); if (wall === M.brick) a(1.6, .18, .2, 0, 1.0, .08, tr, 0); };
  for (let f = 0; f < F; f++) for (let i = 0; i < n; i++) win(-W / 2 + dx * (i + .5), 5.25 + f * fh, 0, 0);
  for (const sx of [-1, 1]) for (let f = 0; f < F; f++) for (let i = 0; i < 3; i++) win(sx * W / 2, 5.25 + f * fh, -1.7 - i * 2.8, sx * Math.PI / 2);
  // shopfront
  b.box(W * .62, 2.35, .12, -W * .13, 1.75, .03, v % 2 ? 0x2f4a4a : 0x3a2f3c); for (let i = 0; i < 3; i++) b.box(W * .19, 1.75, .06, -W * .13 + (i - 1) * W * .2, 1.85, .09, dark, M.glass); b.box(1.25, 2.55, .12, W * .34, 1.6, .03, tr); b.box(1.0, 2.3, .1, W * .34, 1.5, .07, [0x2d6a55, 0xa63a2e, 0x274f7d, 0x7d3040, 0x2d6a55, 0xc98a2b][v], 0); b.box(.6, .9, .04, W * .34, 1.95, .13, dark, M.glass);
  const aw = [0xe2342d, 0x1e7f78, 0xe99a1c, 0x2450a8, 0xe2342d, 0x1e7f78][v], ns = 11, aW = W * .9; if (v !== 3) for (let i = 0; i < ns; i++) { const x = -aW / 2 + aW / ns * (i + .5), c = i % 2 ? 0xf4eedd : aw; b.box(aW / ns, .06, 1.75, x, 3.0, .8, c, 0, [.46, 0, 0]); b.box(aW / ns, .32, .05, x, 2.5, 1.58, c, 0); }
  else b.box(W * .8, .7, .16, -.2, 3.15, .1, 0x274f7d);
  // roof
  if (v % 3 === 0) { const sh = new T.Shape([[-D / 2 - .5, 0], [D / 2 + .5, 0], [0, 3]].map(p => new T.Vector2(...p))); b.add(new T.ExtrudeGeometry(sh, { depth: W + .4, bevelEnabled: false }), 0x9b4038, M.tile, { p: [-W / 2 - .2, H, -D / 2], r: [0, Math.PI / 2, 0] }); b.box(.8, 2.2, .8, W * .28, H + 2.4, -D * .6, 0x9b5040, M.plain); b.box(1, .2, 1, W * .28, H + 3.5, -D * .6, tr); for (const x of [-W * .24, W * .1]) { b.box(1.4, 1.5, 1.6, x, H + 1.15, -1.2, tr); b.box(1, 1, .06, x, H + 1.15, -.38, dark, M.glass); b.box(1.7, .14, 2, x, H + 1.95, -1.15, 0x7d332e, M.tile, [.12, 0, 0]); } }
  else { b.box(W + .1, .5, .25, 0, H + .2, -.1, 0xffffff, wall); b.box(W + .3, .14, .45, 0, H + .5, -.08, tr); b.box(1.6, 1.1, 1.4, -W * .2, H + .5, -4, 0xc9c6cf); b.cyl(.25, .25, 1.4, W * .25, H + .6, -5, STEEL, M.metal); }
  return b.geo();
}
export const lampGeo = () => { const b = new Build(), c = 0x1f5148; b.cyl(.07, .1, 5.4, 0, 2.7, 0, c, 0, 0, 10); b.cyl(.2, .26, .5, 0, .4, 0, c, 0, 0, 12); b.hull([[0, 4.8, 0], [0, 5.5, .35], [0, 5.55, 1.5]], [.05, .05, .05], c, 0, { seg: 8, rings: 8 }); b.hull([[0, 4.2, 0], [0, 5.5, 1.1]], [.03, .03], c, 0, { seg: 6, rings: 3 }); b.cyl(.13, .36, .3, 0, 5.5, 1.6, c, 0, 0, 8); b.cyl(.28, .2, .14, 0, 5.3, 1.6, 0xfff2c0, M.glow, 0, 8); b.box(.05, 1.25, .62, 0, 3.8, -.42, 0xc1322e); b.box(.06, .06, .8, 0, 4.45, -.38, c); return b.geo(); };
export const pylonGeo = () => { const b = new Build(), c = 0xd9523a; for (const x of [-9.9, 9.9]) { b.box(1.3, 40, 1.8, x, 10, 0, c); b.box(1.7, .7, 2.2, x, 30.2, 0, c); b.box(2.6, 12, 4, x, -6, 0, 0xcfc8bd); } for (const y of [9.5, 19, 28]) { b.box(19, 1.5, 1.2, 0, y, 0, c); b.box(19, .25, 1.4, 0, y + .9, 0, 0xf0e6d2); } const N = 12, L = 60; for (const x of [-9.4, 9.4]) for (const sg of [-1, 1]) for (let i = 0; i < N; i++) { const y = t => 1.6 + 27.6 * (1 - t) ** 2, t0 = i / N, t1 = (i + 1) / N, z0 = t0 * L * sg, z1 = t1 * L * sg, dy = y(t1) - y(t0), dz = z1 - z0, l = Math.hypot(dy, dz); b.box(.24, .24, l + .05, x, (y(t0) + y(t1)) / 2, (z0 + z1) / 2, c, 0, [-Math.atan2(dy, dz * 1) * 1 + (sg < 0 ? Math.PI : 0), 0, 0]); b.box(.07, y(t1) - .9, .07, x, (y(t1) + .9) / 2, z1, 0xf0e6d2); } return b.geo(); };
export const fenceGeo = () => { const b = new Build(); for (const y of [1.25, 1.65]) b.box(.09, .09, 5, 0, y, 0, 0xd9523a); b.box(.13, .9, .13, 0, 1.3, 0, 0xd9523a); return b.geo(); };
export const cliffGeo = () => { const b = new Build(); b.box(150, 10, 7, 0, 0, 0, 0xb99a7c, M.rock); let q = 5; const r = () => (q = q * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 34; i++) { const x = (r() - .5) * 146, s = 2 + r() * 3; b.add(new T.DodecahedronGeometry(s, 0), r() > .5 ? 0xa98a70 : 0xc4a688, M.rock, { p: [x, r() * 5 - 5, 3 + r() * 2], r: [r() * 3, r() * 3, 0] }); b.add(new T.DodecahedronGeometry(s, 0), 0xb39479, M.rock, { p: [x + 2, r() * 5 - 5, -3 - r() * 2], r: [r() * 3, r() * 3, 0] }); } return b.geo(); };
export const chevGeo = () => { const s = new T.Shape([[-.55, 0], [.15, .6], [.15, .24], [.6, .24], [.6, -.24], [.15, -.24], [.15, -.6]].map(p => new T.Vector2(...p))); return new Build().add(new T.ExtrudeGeometry(s, { depth: .14, bevelEnabled: false }), 0xffc21a, M.glow).geo(); };
export const mesaGeo = () => { const g = new T.CylinderGeometry(10, 15, 18, 22, 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + .14 * Math.sin(a * 3) + .08 * Math.sin(a * 8 + y) + (Math.abs(y) < 8.9 ? .07 * Math.sin(y * 1.7) : 0); p.setXYZ(i, x * k, y, z * k); } const n = g.toNonIndexed(); n.computeVertexNormals(); return new Build().add(n, (x, y) => (y + 40) % 5 < 1.4 ? 0xe8a66c : (y + 40) % 5 < 2.6 ? 0xb8583c : 0xd07a4e, M.rock).geo(); };

/* ---------- Hellfire Duel scenery ---------- */
export const hellSpikeGeo = sd => { let q = sd * 7919; const r = () => (q = q * 16807 % 2147483647) / 2147483647, b = new Build(); for (let i = 0; i < 5; i++) { const H = i ? 5 + r() * 8 : 17, R = i ? 1.4 + r() * 1.4 : 3.2, g = new T.ConeGeometry(R, H, 7, 5), p = g.attributes.position, a0 = r() * 6; for (let j = 0; j < p.count; j++) { const y = p.getY(j) / H + .5, a = Math.atan2(p.getZ(j), p.getX(j)), k = 1 + .22 * Math.sin(a * 3 + a0 + y * 5); p.setXYZ(j, p.getX(j) * k + Math.sin(a0) * y * y * 1.6, p.getY(j), p.getZ(j) * k + Math.cos(a0) * y * y * 1.6); } const f = g.toNonIndexed(); f.computeVertexNormals(); const x = i ? Math.cos(i * 1.6 + a0 * .1) * 3.4 : 0, z = i ? Math.sin(i * 1.6) * 3.4 : 0; b.add(f, (X, Y) => { const h = Math.sin(X * 9.1 + Y * 5.3 + i) * .5 + .5; return Y < 1.6 ? [0xff7a1e, M.glow] : h > .93 ? [0xffa52e, M.glow] : h > .5 ? [0x54333f, M.rock] : [0x432936, M.rock]; }, 0, { p: [x, H / 2 - .5, z] }); } return b.geo(); };
export const hellGateGeo = () => { const b = new Build(), c = 0x5a3441, c2 = 0x432936; for (const s of [-1, 1]) { b.hull([[s * 11.5, -10, 0], [s * 11.2, 2, 0], [s * 9.8, 9, 0], [s * 5, 13.4, 0], [s * 1.2, 14.2, 0]], [[1.9, 2.1], [1.5, 1.7], [1.25, 1.4], [1, 1.2], [.9, 1]], (x, y) => Math.sin(y * 2.1 + x) > .55 ? c2 : c, M.rock, { seg: 9, rings: 14 }); b.hull([[s * 5, 13.6, 0], [s * 6.6, 17, 0], [s * 5.4, 20.5, 0]], [.8, .55, .1], 0xe9d3b4, 0, { seg: 9, rings: 8 }); b.ell(1.05, .5, .4, s * 2.3, 13.9, 1.1, 0xffb52e, M.glow, [0, 0, s * .45]); for (let i = 0; i < 4; i++) b.add(new T.ConeGeometry(.3, 1.5, 7), 0xe9d3b4, 0, { p: [s * (1 + i * 1.25), 12.5 - i * .32, .3], r: [Math.PI, 0, 0] }); } return b.geo(); };
export const hellPierGeo = () => { const b = new Build(); for (const y of [0, 1, 2]) b.box(9 - y * 1.6, 3.4, 4.5 - y * .8, 0, -8.5 + y * 3.2 - 1.2, 0, y % 2 ? 0x4b2f3b : 0x5a3a46, M.rock); return b.geo(); };

export const boardGeo = () => { const b = new Build(); b.box(3.2, 1.25, .14, 0, 1.75, 0, 0x2a1622); for (const x of [-1, 0, 1]) for (const s of [-1, 1]) b.box(.2, .62, .06, x + .02, 1.75 + s * .22, .09, 0xffb52e, M.glow, [0, 0, s * .72]); for (const x of [-1.2, 1.2]) b.box(.14, 2.4, .14, x, .4, -.02, 0x54333f); return b.geo(); };
export const padGeo = () => { const b = new Build(); b.box(2.5, .03, 4.4, 0, .03, 0, 0x2a1622); for (const z of [-1.3, 0, 1.3]) for (const s of [-1, 1]) b.box(1.2, .04, .36, s * .5, .06, z, 0x46e0d0, M.glow, [0, s * -.62, 0]); return b.geo(); };

/* ---------- pavement people, tyre marks ---------- */
export const personGeo = v => { const b = new Build(), sk = [0xc98d68, 0x8a5a40, 0xe3b08c, 0x6f4632][v % 4], top = [0x2f8f86, 0x7a5bb0, 0xd64a3c, 0xe0a030, 0x34435c][v], leg = [0x2a2a38, 0x3d5273, 0x25232d, 0x4a4652, 0x5b4a40][v], hr = [0x5b3a2a, 0x25232d, 0x8a5a2e, 0x25232d, 0xc9893e][v]; for (const x of [-.09, .09]) { b.hull([[x, .88, 0], [x * 1.1, .48, .02], [x * 1.15, .1, 0]], [.085, .068, .052], leg, 0, { seg: 6, rings: 3, cn: 1 }); b.box(.1, .07, .25, x * 1.15, .035, .04, 0x25232d); } b.hull([[0, .86, 0], [0, 1.1, 0], [0, 1.4, 0]], [[.15, .1], [.17, .11], [.19, .1]], top, 0, { seg: 9, rings: 4, cn: 2 }); const up = v === 3; for (const x of [-1, 1]) { const p = up && x > 0 ? [[x * .2, 1.38, 0], [x * .36, 1.5, .05], [x * .34, 1.78, .06]] : [[x * .2, 1.38, 0], [x * .27, 1.12, .02], [x * .24, .88, .1]]; b.hull(p, [.058, .05, .042], top, 0, { seg: 6, rings: 3, cn: 1 }); b.box(.075, .09, .08, p[2][0], p[2][1] + (up && x > 0 ? .05 : -.04), p[2][2], sk); } for (const [a, c, d, y, z, k] of [[.095, .125, .105, 1.6, 0, sk], [.108, .105, .118, 1.655, -.022, hr]]) b.add(new T.SphereGeometry(1, 10, 7), k, 0, { p: [0, y, z], s: [a, c, d] }); if (v === 2) b.box(.26, .3, .14, 0, 1.22, -.16, 0x3b3a4a); return b.geo(); };
export const skidGeo = () => { const g = new T.PlaneGeometry(1, 1, 1, 1).rotateX(-Math.PI / 2); return new Build().add(g, 0x2b2932, M.line).geo(); };

/* ---------- Mountain Rally pieces ---------- */
export const rampGeo = (full, L = 9, H = full ? 3 : 2.4) => { const b = new Build(), W = full ? 12.4 : 6.6, n = 9, h = t => H * Math.pow(t, 1.6), P = (x, i) => [x, h(i / n), -L * i / n]; const quad = (a, c, d, e, col) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([...a, ...c, ...d, ...a, ...d, ...e], 3)); g.computeVertexNormals(); b.add(g, col); }; for (let i = 0; i < n; i++) { const c = i % 3 === 0 ? 0xe2342d : 0xf1e9da, m = 4; for (let k = 0; k < m; k++) { const x0 = -W / 2 + W * k / m, x1 = x0 + W / m; quad(P(x0, i), P(x1, i), P(x1, i + 1), P(x0, i + 1), k === 0 || k === m - 1 ? c : 0xa9794f); } for (const s of [-1, 1]) { const x = s * W / 2, a = P(x, i), d = P(x, i + 1); quad([x, -.6, a[2]], [x, -.6, d[2]], d, a, 0x7a5238); } } quad([-W / 2, -.6, -L], [W / 2, -.6, -L], [W / 2, H, -L], [-W / 2, H, -L], 0x5f3f2e); for (let k = 0; k < 5; k++) b.box(.2, H + .4, .2, -W / 2 + .3 + (W - .6) * k / 4, H / 2 - .4, -L - .06, 0x7a5238); for (const s of [-1, 1]) for (const z of [0, -L]) { b.box(.09, 1.9, .09, s * (W / 2 + .35), z ? H * .5 + .7 : .7, z, 0xf1e9da); b.box(.05, .5, .75, s * (W / 2 + .35), z ? H * .5 + 1.4 : 1.4, z + .4, 0xffc21a); } return b.geo(); };
export const archGeo = fin => { const b = new Build(), c = fin ? 0x25232d : 0xe2342d; for (const s of [-1, 1]) { b.hull([[s * 8.2, -1, 0], [s * 8.2, 4.2, 0], [s * 7.4, 6.2, 0]], [.75, .72, .72], c, 0, { seg: 10, rings: 7, cn: 2 }); b.hull([[s * 7.5, 6.1, 0], [0, 7.1, 0]], [.72, .74], c, 0, { seg: 10, rings: 6, cn: 1 }); } for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) b.box(.75, .62, .12, -4.9 + i * .753, 5.05 + j * .62, .1, (i + j) % 2 ? 0x25232d : 0xf6f1e6); b.box(10.8, .1, .16, 0, 4.7, .1, c); return b.geo(); };
export const flagGeo = v => { const b = new Build(), c = [0xe2342d, 0xffc21a, 0x2563d9][v]; b.cyl(.045, .06, 5, 0, 2.3, 0, 0xf1e9da, 0, 0, 8); for (let i = 0; i < 7; i++) b.box(.05, .5, .95 - i * .06, 0, 4.5 - i * .52, .5 - i * .03, i % 3 === 1 ? 0xf6f1e6 : c); return b.geo(); };
export const bannerGeo = v => { const b = new Build(), c = [0xe2342d, 0xffc21a, 0x2563d9][v]; for (const z of [-1.9, 0, 1.9]) b.box(.07, 1.5, .07, .06, .4, z, 0x3b3944); b.box(.06, .95, 3.96, 0, .72, 0, c); for (let i = 0; i < 6; i++) b.box(.075, .42, .28, 0, .72, -1.5 + i * .6, 0xf6f1e6, 0, [.45, 0, 0]); return b.geo(); };
export const tentGeo = () => { const b = new Build(); for (const x of [-1.7, 1.7]) for (const z of [-1.7, 1.7]) b.box(.08, 2.6, .08, x, 1, z, 0xd8d3c6); b.cyl(.1, 2.75, 1.1, 0, 2.8, 0, 0xf6f1e6, 0, [0, Math.PI / 4, 0], 4); b.box(3.5, .3, 3.5, 0, 2.2, 0, 0xe2342d); return b.geo(); };
export const heliGeo = () => { const b = new Build(), c = 0xffc21a, k = 0x25232d; b.ell(1.05, 1.05, 1.9, 0, 0, 0, (x, y, z) => z < -.5 && y > -.35 ? [0x27384a, M.glass] : [c, 0]); b.hull([[0, .35, 1.2], [0, .45, 3], [0, .6, 5]], [.55, .28, .14], c, 0, { seg: 10, rings: 5, cn: 2 }); b.box(.08, 1.3, .7, 0, 1, 5, k); b.cyl(.12, .12, .6, 0, 1.2, 0, k); for (const s of [-1, 1]) { b.box(.09, .09, 3.2, s * .95, -1.5, -.1, k); for (const z of [-.8, .8]) b.box(.07, .7, .07, s * .85, -1.15, z, k); } return b.geo(); };
export const rotorGeo = () => { const b = new Build(); for (const a of [0, Math.PI / 2]) b.box(9, .04, .28, 0, 0, 0, 0x25232d, 0, [0, a, 0]); return b.geo(); };
export const tapeGeo = () => { const b = new Build(); for (const z of [-2, 2]) b.box(.07, 1.2, .07, 0, .5, z, 0xf1e9da); for (let i = 0; i < 8; i++) b.box(.03, .14, .5, 0, .92, -1.75 + i * .5, i % 2 ? 0xe2342d : 0xf6f1e6); return b.geo(); };

/* ---------- Heat Run pieces ---------- */
export const copLights = (w, y, z, bb) => { const b = new Build(); b.box(w * 1.1, .05, .3, 0, y + .02, z, 0x25232d); for (const s of [-1, 1]) b.box(w * .46, .15, .24, s * w * .29, y + .11, z, 0xffffff, s < 0 ? M.copR : M.copB); b.box(w * .9, .1, .08, 0, bb[1] + .42, bb[5] + .04, 0x25232d); for (const s of [-1, 1]) b.box(.2, .1, .06, s * .3, bb[1] + .72, bb[5] + .03, 0xffffff, s < 0 ? M.copB : M.copR); return b.geo(); };
export const spikeGeo = () => { const b = new Build(); b.box(3.3, .05, .5, 0, .03, 0, 0x25232d); for (let i = 0; i < 16; i++) b.add(new T.ConeGeometry(.05, .2, 5), 0xd8dae0, M.metal, { p: [-1.55 + i * .207, .14, (i % 2 ? 1 : -1) * .11] }); for (const s of [-1, 1]) b.box(.14, .06, .52, s * 1.62, .035, 0, 0xe2342d); return b.geo(); };
export const breakerGeo = () => { const b = new Build(), c = 0xe99a1c, k = 0x3b3944; for (const s of [-1, 1]) for (const z of [-1, 1]) { b.box(.22, 9, .22, s * 8.7, 4.5, z, c); for (let i = 0; i < 4; i++) b.box(.1, 2.7, .1, s * 8.7, 1.4 + i * 2.1, 0, c, 0, [z * .75, 0, 0]); } b.box(18, .3, .3, 0, 8.8, 1, c); b.box(18, .3, .3, 0, 8.8, -1, c); b.box(18, .3, .3, 0, 7.4, 1, c); for (let i = 0; i < 12; i++) b.box(.12, 1.9, .12, -8 + i * 1.46, 8.1, 1, c, 0, [0, 0, i % 2 ? .75 : -.75]); for (let i = 0; i < 9; i++) b.cyl(.55, .55, 11, 0, 9.5 + (i > 4 ? .95 : 0), (i % 5 - 2) * 1.05 + (i > 4 ? .5 : 0) * 0 - .1, i % 2 ? 0x9a9da8 : 0xb9bcc6, 0, [0, 0, Math.PI / 2], 12); b.box(6, 1.5, .1, 0, 7.9, 1.25, k); for (let i = 0; i < 7; i++) b.box(.36, 1.5, .03, -2.7 + i * .9, 7.9, 1.31, 0xffc21a, 0, [0, 0, .5]); return b.geo(); };
export const targetGeo = () => { const b = new Build(); b.box(.34, 2.3, .34, 0, 1.15, 0, 0xe2342d); b.box(.38, .3, .38, 0, 1.6, 0, 0xf6f1e6); b.box(.38, .3, .38, 0, .9, 0, 0xf6f1e6); b.add(new T.TorusGeometry(.95, .13, 6, 26), 0xffc21a, M.glow, { p: [0, 3.5, 0] }); b.add(new T.ConeGeometry(.5, .85, 4), 0xffc21a, M.glow, { p: [0, 3.5, 0], r: [Math.PI, 0, 0] }); return b.geo(); };
