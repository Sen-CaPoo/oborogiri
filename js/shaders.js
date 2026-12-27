// 著色器片段與賽璐璐材質工廠
import * as THREE from 'three';

// 全域共用 uniform（所有材質參考同一份物件）
export const U = {
  uTime: { value: 0 }, uKeyDir: { value: new THREE.Vector3(-.5, 1, .35).normalize() }, uKeyCol: { value: new THREE.Color(.98, .95, .95) },
  uAmbA: { value: new THREE.Color(.42, .48, .74) }, uAmbB: { value: new THREE.Color(.30, .25, .42) },
  uRimDir: { value: new THREE.Vector3(.35, .5, -.8).normalize() }, uRimCol: { value: new THREE.Color(.6, .8, 1.4) },
  uLightMap: { value: null }, uLightXf: { value: new THREE.Vector4(0, 0, 1 / 48, 1) },
  uFogCol: { value: new THREE.Color(.03, .05, .12) }, uFogP: { value: new THREE.Vector4(22, 60, 1, .08) },
  uNoise: { value: null }, uWind: { value: new THREE.Vector4(.8, .3, 1, 0) }, uPlayer: { value: new THREE.Vector3() }, uScreen: { value: new THREE.Vector2(1, 1) },
  uLeafT: { value: null }, uShadow: { value: null }, uDisturb: { value: null }, uDark: { value: 0 }, uFocus: { value: new THREE.Vector4(.5, .5, .1, 1) }, uClear: { value: 0 },
};
export const shared = (names, extra = {}) => { const o = { ...extra }; for (const n of names) o[n] = U[n]; return o; };
const TOON_U = ['uTime', 'uKeyDir', 'uKeyCol', 'uAmbA', 'uAmbB', 'uRimDir', 'uRimCol', 'uLightMap', 'uLightXf', 'uFogCol', 'uFogP', 'uNoise', 'uWind', 'uPlayer', 'uScreen', 'uDark', 'uFocus', 'uClear', 'uLeafT'];

export const GL_LIGHT = /* glsl */`
uniform sampler2D uLightMap; uniform vec4 uLightXf;
vec3 lmap(vec2 xz){ vec2 u=(xz-uLightXf.xy)*uLightXf.z+.5; vec2 e=smoothstep(.0,.06,u)*smoothstep(1.,.94,u); vec3 l=texture2D(uLightMap,u).rgb*e.x*e.y; return l/(1.+.30*max(l.r,max(l.g,l.b))); }
vec3 lgrad(vec2 xz){ float e=.55; vec3 w=vec3(.35,.45,.2); return vec3(dot(lmap(xz+vec2(e,0.))-lmap(xz-vec2(e,0.)),w),0.,dot(lmap(xz+vec2(0.,e))-lmap(xz-vec2(0.,e)),w)); }
`;
export const GL_FOG = /* glsl */`
uniform vec3 uFogCol; uniform vec4 uFogP;
vec3 fog(vec3 c, vec3 wp, vec3 cam){ float d=distance(wp,cam); float f=smoothstep(uFogP.x,uFogP.y,d)*uFogP.z; return mix(c,uFogCol,clamp(f,0.,1.)); }
`;

const TOON_VS = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute vec4 aFx; attribute float aAo; varying float vAo;
#ifndef USE_COLOR
attribute vec3 color;
#endif
#ifdef INST
attribute vec4 skinIndex; attribute vec4 skinWeight; attribute vec4 iPos; attribute vec4 iA; attribute vec4 iB; uniform highp sampler2D uBones;
mat4 bm(float b,float r){ int x=int(b+.5)*3,y=int(r+.5); vec4 a=texelFetch(uBones,ivec2(x,y),0),c=texelFetch(uBones,ivec2(x+1,y),0),d=texelFetch(uBones,ivec2(x+2,y),0); return mat4(a.x,c.x,d.x,0.,a.y,c.y,d.y,0.,a.z,c.z,d.z,0.,a.w,c.w,d.w,1.); }
varying vec4 vA; varying vec4 vB;
#endif
#ifdef CLOTH
attribute vec2 aUv; varying vec2 vQ;
#endif
uniform float uTime; uniform vec4 uWind; uniform vec3 uPlayer; uniform vec3 uKeyDir; uniform vec2 uScreen; uniform float uOutline; uniform sampler2D uNoise;
varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec4 vFx; varying vec3 vO; varying float vFade;
void main(){
  vFade=0.;
  vec3 transformed=position; vec3 objectNormal=normal; vO=position; vC=color; vFx=aFx; vAo=aAo;
  #ifdef CLOTH
    vQ=aUv;
  #endif
  #ifdef INST
    mat4 m=bm(skinIndex.x,iA.y)*skinWeight.x; if(skinWeight.y>.02) m+=bm(skinIndex.y,iA.y)*skinWeight.y; if(skinWeight.z>.02) m+=bm(skinIndex.z,iA.y)*skinWeight.z;
    transformed=(m*vec4(position,1.)).xyz; objectNormal=mat3(m)*normal;
    transformed*=iA.x; float cy=cos(iPos.w),sy=sin(iPos.w); mat3 ry=mat3(cy,0.,-sy,0.,1.,0.,sy,0.,cy); transformed=ry*transformed; objectNormal=ry*objectNormal;
    #ifdef FLUTTER
      transformed+=vec3(0.,sin(uTime*7.+vO.x*5.+iPos.x)*.08,0.)*aFx.w;
    #endif
    vec4 wp=vec4(transformed+iPos.xyz,1.); vA=iA; vB=iB;
  #else
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <skinning_vertex>
    #ifdef USE_INSTANCING
      vFade=instanceMatrix[0][3]; vec4 wp=modelMatrix*vec4((instanceMatrix*vec4(transformed,1.)).xyz,1.); objectNormal=mat3(instanceMatrix)*objectNormal;
      float sw=aFx.w; vec2 nq=wp.xz*.045-uWind.xy*uTime*.06; float gust=texture2D(uNoise,nq).r; wp.xz+=uWind.xy*sw*(gust*1.6-.4+sin(uTime*2.3+wp.x*1.7+wp.y*2.+wp.z)*.18)*uWind.z;
    #else
      vec4 wp=modelMatrix*vec4(transformed,1.);
    #endif
  #endif
  vN=normalize(mat3(modelMatrix)*objectNormal);
  #ifdef SHADOW
    wp.xz-=uKeyDir.xz/max(uKeyDir.y,.2)*max(wp.y,0.); wp.y=.02;
  #endif
  vW=wp.xyz; vec4 cp=projectionMatrix*viewMatrix*wp;
  #ifdef OUTLINE
    vec3 vn=normalize(mat3(viewMatrix)*vN); vec2 off=normalize(vn.xy+1e-5)*length(vn.xy); float dist=cp.w;
    float px=uOutline*aFx.z*clamp(20./max(dist,1.),.55,2.4);
    cp.xy+=off*px*2./uScreen*cp.w; cp.z+=.0004*cp.w;
  #endif
  gl_Position=cp;
}`;

const TOON_FS = /* glsl */`
precision highp float;
uniform float uTime; uniform vec3 uKeyDir,uKeyCol,uAmbA,uAmbB,uRimDir,uRimCol; uniform sampler2D uNoise; uniform vec2 uScreen; uniform float uDark; uniform vec4 uFocus; uniform float uClear; uniform sampler2D uLeafT;
uniform float uSelfLit; uniform float uFlash; uniform vec3 uFlashCol; uniform float uDissolve; uniform float uAlpha; uniform vec4 uAccent;
#ifdef FACE
uniform sampler2D uFace; uniform vec4 uFaceXf;
#endif
#ifdef CLOTH
uniform sampler2D uCloth; varying vec2 vQ;
#endif
varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec4 vFx; varying vec3 vO; varying float vAo; varying float vFade; // vFade：投射物的透明度（寫在實例矩陣沒用到的第四列）
#ifdef INST
varying vec4 vA; varying vec4 vB;
#endif
${GL_LIGHT}${GL_FOG}
float dith(vec2 p){ ivec2 i=ivec2(mod(p,4.)); int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i.x+i.y*4])+.5)/16.; }
float hs1(float n){ return fract(sin(n*127.1)*43758.5453); }
vec3 envc(vec3 r,float ro){ float y=r.y+.10*sin(r.x*5.+r.z*4.); vec3 sky=mix(vec3(.10,.13,.26),vec3(.42,.55,.95),smoothstep(-.1,.9,y)); float hz=smoothstep(.16+ro,.02,abs(y-.12)); float up=smoothstep(.55-ro,.70+ro,y)*smoothstep(1.02,.86,y); return sky*(.55+.45*step(0.,y))+vec3(1.15,1.05,.95)*hz*.8+vec3(1.1,1.2,1.5)*up*.75; }
void main(){
  float hd=length((gl_FragCoord.xy/uScreen-uFocus.xy)*vec2(uScreen.x/uScreen.y,1.));
  if(vFade>.002&&(1.-vFade)*(1.-uClear*(1.-smoothstep(.040,.135,hd)))<fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard;
  #ifdef SHADOW
    #ifdef INST
      if(vA.w>.5) discard;
    #endif
    #ifdef LEAF
      if(floor(vFx.x+.5)==10.){ if(texture2D(uLeafT,vFx.yz).a<.4) discard; } else { vec2 q=vO.xz*1.7+vO.y; if(texture2D(uNoise,q).g<.42) discard; }
    #endif
    gl_FragColor=vec4(1.); return;
  #else
  float dis=uDissolve; float flash=uFlash; vec3 tint=vec3(1.); float frz=0.; float elite=0.;
  #ifdef INST
    dis=max(dis,vA.w); flash=max(flash,vA.z); tint=vB.rgb; frz=fract(vB.w); elite=floor(vB.w);
  #endif
  #ifdef INST
    if(vW.z>uFocus.w+.25&&uClear>.0&&(1.-smoothstep(.030,.085,hd))*.62>dith(gl_FragCoord.xy)) discard; // 擋在主角前面的妖怪變半透明
  #endif
  #ifdef FADE
    { vec2 sp=gl_FragCoord.xy/uScreen; vec2 d=(sp-uFocus.xy)*vec2(uScreen.x/uScreen.y,1.); float r=smoothstep(uFocus.z*2.4,uFocus.z*.9,length(d)); if(vW.z>uFocus.w-.3&&vW.y>.9&&r*.82>dith(gl_FragCoord.xy)) discard; }
  #endif
  vec3 dc=vec3(0.);
  if(dis>.001){ float n=texture2D(uNoise,vO.xy*.9+vO.zx*.7).r; float e=n-dis*1.15+.08; if(e<0.) discard; dc=mix(vec3(3.2,.9,.18),vec3(.5,.02,.05),smoothstep(0.,.1,e))*smoothstep(.14,.0,e); }
  if(uAlpha<.999&&uAlpha<dith(gl_FragCoord.xy)) discard;
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 V=normalize(cameraPosition-vW);
  vec3 base=vC*tint; float mat=floor(vFx.x+.5);
  #ifdef PROP
    if(mat!=10.){ float pn=texture2D(uNoise,vO.xy*.31+vO.zx*.23).r, p2=texture2D(uNoise,vO.xz*.9+vO.y*.7).b; base*=.66+.62*pn; base*=.90+.22*smoothstep(.45,.60,p2); float cw=length(fwidth(N))/(length(fwidth(vW))+3e-3); base*=1.+.55*smoothstep(5.,24.,cw)*step(.02,N.y+.4); }
  #endif
  #ifdef LEAF
    if(mat==10.){
      #ifdef OUTLINE
        discard;
      #endif
      vec4 lt=texture2D(uLeafT,vFx.yz); if(lt.a<.42) discard; base*=.38+.92*lt.r; }
    if(mat==6.){ vec2 lq=abs(vN.y)>.55?vO.xz:(abs(vN.x)>abs(vN.z)?vO.zy:vO.xy); vec4 lt=texture2D(uNoise,lq*.42); float l2=texture2D(uNoise,lq*.83+.3).g; float cell=smoothstep(.62,.30,lt.g)*.6+smoothstep(.55,.25,l2)*.4; base*=.50+.95*cell; }
  #endif
  vec3 em=vec3(0.);
  #ifdef CLOTH
    if(mat==8.){ vec4 q=texture2D(uCloth,vQ); base*=pow(q.rgb,vec3(2.2)); em+=base*max(q.a-.5,0.)*0.; }
  #endif
  float hEdge=1.,hLat=.5,hT=0.,bEdge=0.;
  #ifdef CLOTH
    if(mat==2.){ float id=floor(vQ.x+.001); hLat=fract(vQ.x+.001); hT=vQ.y; if(vQ.x>.5){ hEdge=smoothstep(.0,.20,hLat)*smoothstep(1.,.80,hLat); float st=texture2D(uNoise,vec2(hLat*.42+id*.371,hT*.10+id*.13)).b; base*=mix(.70,1.,hEdge)*(.90+.20*hs1(id))*mix(.84,1.04,smoothstep(.36,.56,st)); base*=mix(.80,1.,smoothstep(0.,.35,hT)); } }
    if(mat==12.){ float n=texture2D(uNoise,vec2(vQ.y*2.6,.21)).b; bEdge=smoothstep(-.02,.02,vQ.x-(.72+(n-.5)*.20)); base=mix(vec3(.30,.34,.44),base,bEdge); }
  #endif
  #ifdef FACE
    if(mat==1.&&vO.z>uFaceXf.y*0.){ vec2 fu=(vO.xy-uFaceXf.xy)*uFaceXf.zw; if(fu.x>0.&&fu.x<1.&&fu.y>0.&&fu.y<1.){ vec4 f=texture2D(uFace,fu); float g=smoothstep(.05,.2,N.z*0.+vFx.w); base=mix(base,pow(f.rgb,vec3(2.2)),f.a*g); em+=pow(f.rgb,vec3(2.2))*f.a*g*.16; } }
  #endif
  #ifdef OUTLINE
    vec3 oc=base*vec3(.16,.12,.2)+vec3(.004,.003,.01);
    oc=mix(oc,vec3(1.6,.25,.1),elite>1.5?.75:0.); oc=mix(oc,vec3(2.6,1.7,.5),elite>.5&&elite<1.5?.8:0.); oc=mix(oc,uFlashCol*1.2,flash*.8); oc+=uAccent.rgb*uAccent.a+dc;
    gl_FragColor=vec4(fog(oc*(1.-uDark*(1.-uSelfLit)*.85),vW,cameraPosition),1.); return;
  #else
  #ifdef LEAF
    float ln=mat==6.?texture2D(uNoise,vW.xz*.55+vW.y*.37).g:0.; if(mat==6.){ float f0=1.-abs(dot(N,V)); if(f0>.62&&ln<(f0-.62)*2.1) discard; }
  #endif
  float occ=smoothstep(.10,.95,vAo); float ndl=dot(N,uKeyDir)-occ*(mat==1.?.55:.62); float w=mat==1.?.06:.035; float lit=smoothstep(-w,w,ndl-.08);
  #ifdef LEAF
    if(mat==6.) lit=smoothstep(-.04,.04,ndl-.30+(ln-.45)*.9); if(mat==10.) lit=smoothstep(-.12,.16,ndl-.22+(texture2D(uNoise,vW.xz*.22+vW.y*.2).r-.5)*1.1);
  #endif
  float mid=smoothstep(-.02,.02,ndl-.62);
  vec3 amb=mix(uAmbB,uAmbA,N.y*.5+.5);
  vec3 sh=base*amb; if(mat==1.||mat==5.){ sh=base*(amb*.30+vec3(.56,.40,.45)); lit=mat==1.?smoothstep(-.10,.10,ndl+.02):lit; }
  if(mat==0.||mat==8.||mat==9.) sh*=mix(vec3(1.),base/(max(base.r,max(base.g,base.b))+.04),.34);
  sh*=1.-occ*((mat==1.||mat==5.)?.26:.46); vec3 col=mix(sh,base*uKeyCol*1.12,lit)+base*uKeyCol*mid*.10;
  if(mat==1.||mat==5.){ float bd=exp(-pow((ndl-(mat==1.?-.02:.08))*7.,2.)); col+=base*vec3(.20,.035,.02)*bd; }
  #ifdef CLOTH
    if(mat==8.||mat==0.){ float cv=length(fwidth(N))/(length(fwidth(vW))+2e-4); col*=1.-.30*smoothstep(16.,60.,cv); col+=base*(vec3(.10,.12,.20)+.35*uKeyCol)*pow(1.-max(dot(N,V),0.),3.)*.5; }
  #endif
  if(mat==2.){
    #ifdef CLOTH
      float hs=1./(uFaceXf.z*.74); vec3 hc=vec3(0.,uFaceXf.y+.535*hs,-.035*hs); vec3 hd=normalize(vO-hc); float onH=step(length(vO-hc),hs*.86); float tri=abs(hLat-.5)*2.; float idh=hs1(floor(vQ.x+.001)+3.7);
      float ye=hd.y-(.60-.20*V.y)+tri*.070-(idh-.5)*.135; float ring=smoothstep(.054,.026,abs(ye))*hEdge*(.55+.45*hs1(floor(vQ.x+.001)+9.1)); float core=smoothstep(.024,.009,abs(ye+.010))*smoothstep(.70,.30,tri)*step(.35,hs1(floor(vQ.x+.001)+5.3));
      float rope=(1.-onH)*smoothstep(.10,.03,abs(hT-.24-tri*.05+(idh-.5)*.10))*smoothstep(.9,.3,tri)*step(.5,vQ.x); float fz=smoothstep(.05,.45,dot(N,normalize(V+uKeyDir*.6)));
      col+=((base*1.7+vec3(.045,.050,.085))*ring*.60+(base*1.2+vec3(.22,.23,.30))*core*.60)*onH*fz*(.45+.55*lit); col+=(base*1.1+vec3(.07,.075,.11))*rope*.6*(.35+.65*lit);
    #else
      float jag=texture2D(uNoise,vec2(vO.x*7.+vO.z*5.,.3)).b; float y=dot(N,normalize(vec3(0.,1.,0.)+V*.45)); float ring=smoothstep(.10,.05,abs(y-.86+(jag-.5)*.20)); col+=(base*1.7+vec3(.07,.075,.11))*ring*(.35+.65*lit);
    #endif
  }
  if(mat==9.){ vec3 H=normalize(uKeyDir+V); float nh=max(dot(N,H),0.); float s=smoothstep(.42,.70,pow(nh,30.)); float s2=smoothstep(.30,.75,pow(nh,8.)); float f=pow(1.-max(dot(N,V),0.),3.); col+=(base*.5+vec3(.02))*uKeyCol*s2*.55+uKeyCol*s*.42*(1.-occ)+(vec3(.20,.25,.42)+base*.3)*f*.32*(1.-occ); }
  if(mat==13.){ vec3 H=normalize(uKeyDir+V); float nh=max(dot(N,H),0.); float gr=texture2D(uNoise,vO.xy*2.7+vO.zx*2.1).r; float s=smoothstep(.35,.85,pow(nh,11.)*(.75+.5*gr)); col*=.90+.20*gr; col+=(base*.9+vec3(.035,.030,.030))*uKeyCol*s*.55*(1.-occ); }
  if(mat==12.){ vec3 r=reflect(-V,N); col=base*(.30+.9*envc(r,.05))+uKeyCol*smoothstep(.55,.75,pow(max(dot(N,normalize(uKeyDir+V)),0.),18.))*.8; col=mix(col,base*1.15+vec3(.12),bEdge*.75);
    #ifdef CLOTH
      float gp=fract(uTime*.28)*2.4-.5; col+=(vec3(.8,.9,1.1)+vC)*exp(-pow((vQ.y-gp+vQ.x*.10)*13.,2.))*.9; em+=vC*smoothstep(.90,.985,vQ.x)*1.1;
    #endif
  }
  if(mat==3.){ vec3 H=normalize(uKeyDir+V); float s=smoothstep(.5,.62,pow(max(dot(N,H),0.),22.)); vec3 ev=envc(reflect(-V,N),.04); col=base*(.22+1.05*ev)+base*uKeyCol*lit*.22; col+=(base*.6+.5)*uKeyCol*s*1.2; }
  if(mat==7.){ float n=texture2D(uNoise,vec2(vO.x*.9+vO.z*.7,vO.y*.7-uTime*1.1)).r; em+=base*(.8+smoothstep(.45,.6,n)*2.4); }
  if(mat!=10.) em+=base*vFx.y*(1.+.12*sin(uTime*9.+vW.x*3.+vW.z*5.));
  vec3 L=lmap(vW.xz); vec3 g=lgrad(vW.xz); vec3 ld=normalize(vec3(g.x,.55*length(g)+.02,g.z)); float nd2=dot(N,ld);
  col+=base*L*(.32+.95*smoothstep(-.05,.12,nd2-.1));
  #ifdef LEAF
    if(mat==10.) col+=base*uRimCol*.40*pow(max(dot(-V,uRimDir),0.)*.5+.5,2.)*smoothstep(-.2,.7,N.y)*.8;
  #endif
  float fr=1.-max(dot(N,V),0.); float rim=smoothstep(.60,.76,fr+.12*dot(N,uRimDir))*smoothstep(-.35,.45,dot(N,uRimDir));
  col+=uRimCol*(.10+.75*base)*rim*(mat==1.?.35:mat==2.?.50:mat==10.?0.:1.);
  if(mat!=10.) col+=L*smoothstep(.55,.72,fr)*smoothstep(0.,.3,nd2)*.7;
  col+=em;
  if(frz>.01){ float n=texture2D(uNoise,vO.xy*1.4).b; col=mix(col,vec3(.35,.75,1.25)*(.45+.8*lit+.5*n),frz*.8); col+=vec3(.5,.9,1.3)*smoothstep(.5,.8,fr)*frz; }
  if(elite>.5) col+=(elite>1.5?vec3(1.5,.18,.1):vec3(1.5,.85,.2))*smoothstep(.45,.95,fr)*(.55+.25*sin(uTime*5.));
  col=mix(col,uFlashCol*1.35,flash*.85); col+=uAccent.rgb*uAccent.a*smoothstep(.3,.9,fr); col+=dc;
  col*=(1.-uDark*(1.-uSelfLit)*.82)*(1.-vFade*.4);
  #ifndef NOFOG
  col=fog(col,vW,cameraPosition);
  #endif
  gl_FragColor=vec4(col,1.);
  #endif
  #endif
}`;

// 產生一組材質：主體、外框線、投影
export function toonSet(o = {}) {
  const def = {}; if (o.inst) def.INST = 1; if (o.face) def.FACE = 1; if (o.fade) def.FADE = 1; if (o.leaf) def.LEAF = 1; if (o.flutter) def.FLUTTER = 1; if (o.nofog) def.NOFOG = 1; if (o.cloth) def.CLOTH = 1; if (o.prop) def.PROP = 1;
  const own = {
    uOutline: { value: o.outline ?? 1.6 }, uSelfLit: { value: o.selfLit ?? 0 }, uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color(1, 1, 1) }, uDissolve: { value: 0 }, uAlpha: { value: 1 }, uAccent: { value: new THREE.Vector4(0, 0, 0, 0) },
    uFace: { value: o.face || null }, uFaceXf: { value: o.faceXf || new THREE.Vector4(0, 0, 1, 1) }, uBones: { value: o.bones || null }, uCloth: { value: o.cloth || null },
  };
  const mk = (d, side) => new THREE.ShaderMaterial({ vertexShader: TOON_VS, fragmentShader: TOON_FS, uniforms: shared(TOON_U, own), defines: { ...def, ...d }, side });
  const main = mk({}, o.double ? THREE.DoubleSide : THREE.FrontSide), outline = mk({ OUTLINE: 1 }, THREE.BackSide), shadow = mk({ SHADOW: 1 }, THREE.DoubleSide);
  shadow.depthTest = false; shadow.depthWrite = false;
  return { main, outline, shadow, u: own };
}

// 將一個幾何體變成「主體＋外框＋投影」三層，回傳群組
export function toonMesh(geo, set, o = {}) {
  const g = new THREE.Group(); const mk = m => o.skeleton ? new THREE.SkinnedMesh(geo, m) : o.count ? new THREE.InstancedMesh(geo, m, o.count) : new THREE.Mesh(geo, m);
  const a = mk(set.main); a.frustumCulled = false; a.layers.enable(2); if (o.hero) a.layers.enable(3); g.add(a); g.main = a; g.parts = [a];
  if (o.outline !== false) { const b = mk(set.outline); b.frustumCulled = false; if (o.hero) b.layers.enable(3); g.add(b); g.line = b; g.parts.push(b); }
  if (o.shadow !== false) { const c = mk(set.shadow); c.frustumCulled = false; c.layers.set(1); g.add(c); g.shadow = c; g.parts.push(c); }
  if (o.skeleton) for (const m of g.parts) m.bind(o.skeleton, new THREE.Matrix4());
  if (o.count) for (const m of g.parts) { if (m !== a) m.instanceMatrix = a.instanceMatrix; m.count = 0; }
  return g;
}

// 特效色盤：每個屬性五色（墨線、深、中、亮、核心）
export const PAL = {
  fire: ['#2a0206', '#b3120a', '#ff4d0f', '#ffb02e', '#fff6d0'], ice: ['#04122e', '#1159b8', '#3cb6ff', '#a8ecff', '#ffffff'],
  bolt: ['#160434', '#5a1fd1', '#a35bff', '#e3b7ff', '#ffffff'], water: ['#02143a', '#0b46b5', '#1f8df0', '#8fdcff', '#ffffff'],
  wind: ['#03241c', '#0c8a66', '#36e0a0', '#b9ffd9', '#ffffff'], holy: ['#3a2200', '#d98a0a', '#ffc93a', '#ffefa6', '#ffffff'],
  moon: ['#0a0b30', '#3b47c4', '#8c9dff', '#d6deff', '#ffffff'], petal: ['#3a0420', '#d12a72', '#ff7fb2', '#ffc7dd', '#fff4f8'],
  shadow: ['#050208', '#2a0a4a', '#6a1fa0', '#c060ff', '#f4d0ff'], blood: ['#1a0004', '#7a0010', '#d8102a', '#ff5a5a', '#ffe0d8'],
  poison: ['#0a1402', '#3f7a08', '#8fd61a', '#dcff70', '#fcffe0'], white: ['#20242e', '#8a94a8', '#d4dcec', '#f6faff', '#ffffff'],
};
export const PAL_ID = Object.fromEntries(Object.keys(PAL).map((k, i) => [k, i]));
const palTex = (() => {
  const ks = Object.keys(PAL), d = new Float32Array(8 * ks.length * 4);
  ks.forEach((k, j) => PAL[k].forEach((h, i) => { const c = new THREE.Color(h), o = (j * 8 + i) * 4, b = [1, 1, 1.25, 1.55, 2.0][i]; d[o] = c.r * b; d[o + 1] = c.g * b; d[o + 2] = c.b * b; d[o + 3] = 1; }));
  const t = new THREE.DataTexture(d, 8, ks.length, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t;
})();
export const palCol = (k, i) => { const c = new THREE.Color(PAL[k][i]); return c; };
export const GL_PAL = /* glsl */`
uniform sampler2D uPal; vec3 pal(float p,int i){ return texelFetch(uPal,ivec2(i,int(p+.5)),0).rgb; }
vec3 band(float p,float v){ float w=fwidth(v)*.8+.004; vec3 c=pal(p,0); c=mix(c,pal(p,1),smoothstep(.12-w,.12+w,v)); c=mix(c,pal(p,2),smoothstep(.34-w,.34+w,v)); c=mix(c,pal(p,3),smoothstep(.58-w,.58+w,v)); c=mix(c,pal(p,4),smoothstep(.80-w,.80+w,v)); return c; }
`;
export const uPal = { value: palTex };
