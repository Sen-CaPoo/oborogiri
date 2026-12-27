// 渲染核心：HDR 場景、動態光照圖、投影遮罩、水面反射、後製（泛光、光芒、調色、衝擊格）
import * as THREE from 'three';
import { U, GL_LIGHT } from './shaders.js';
import { clamp, damp, lerp, fbmTile, voronoiTile, perlinTile, rand } from './util.js';

export const QUALITY = [
  { name: '省電', scale: .62, dpr: 1, msaa: 0, bloom: 4, reflect: false, grass: .35, outline: false, parts: .45, shadow: .5, h: 1.35, vol: 0, ao: 0 },
  { name: '標準', scale: .82, dpr: 1.25, msaa: 2, bloom: 5, reflect: true, grass: .65, outline: true, parts: .75, shadow: .5, h: 1.15, vol: 1, ao: 0 },
  { name: '精緻', scale: 1, dpr: 1.5, msaa: 4, bloom: 6, reflect: true, grass: 1, outline: true, parts: 1, shadow: .75, h: 1, vol: 1, ao: 1 },
  { name: '極致', scale: 1, dpr: 2, msaa: 4, bloom: 6, reflect: true, grass: 1.35, outline: true, parts: 1.2, shadow: 1, h: 1, vol: 1, ao: 1 },
];

export const R = {
  renderer: null, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(32, 1, .1, 400), q: QUALITY[2], qi: 2, w: 1, h: 1, dyn: 1,
  lights: [], disturb: [], reflectOn: false, focus: new THREE.Vector3(),
  fx: { soft: 1, exposure: 1, bloom: 1, ray: 0, raySrc: new THREE.Vector3(0, 60, -120), sat: 1.06, contrast: 1.05, shadowTint: new THREE.Color(.96, .98, 1.08), hiTint: new THREE.Color(1.04, 1.0, .95), vig: .55, tilt: .5, ca: 0, radial: 0, center: new THREE.Vector2(.5, .5), speed: 0, impact: 0, impactInv: 0, flash: 0, flashCol: new THREE.Color(1, 1, 1), fade: 0, fadeCol: new THREE.Color(0, 0, 0), bars: 0, hurt: 0, frost: 0, desat: 0, rim: 1, ao: 1, vol: 1, mist: 1, streak: 1 },
  waves: [], mistCol: new THREE.Color(.1, .15, .3), volOn: false,
};

const FSQ_VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const fsGeo = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2)); return g; })();
const fsMesh = new THREE.Mesh(fsGeo), fsScene = new THREE.Scene(), fsCam = new THREE.Camera(); fsMesh.frustumCulled = false; fsScene.add(fsMesh);
const pass = (fs, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: FSQ_VS, fragmentShader: 'precision highp float; varying vec2 vUv;\n' + fs, uniforms, depthTest: false, depthWrite: false, ...o });
export function blit(mat, rt, clear = false) { fsMesh.material = mat; R.renderer.setRenderTarget(rt); if (clear) R.renderer.clear(); R.renderer.render(fsScene, fsCam); }
const RT = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });

// 雜訊貼圖：R 雲狀 fbm、G 細胞、B 高頻、A 裂紋
function noiseTex() {
  const N = 256, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, o = (y * N + x) * 4, a = fbmTile(u, v, 4, 5, 3), vo = voronoiTile(u, v, 9, 5), b = fbmTile(u, v, 16, 3, 41), cr = voronoiTile(u + a * .04, v + b * .03, 6, 21);
    d[o] = clamp(a * 1.35 + .5) * 255; d[o + 1] = clamp(vo[0] * 1.15) * 255; d[o + 2] = clamp(b * 1.4 + .5) * 255; d[o + 3] = clamp((cr[1] - cr[0]) * 2.2) * 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

const LM = 48, LMN = 192, MAXL = 320;
let splat, splatGeo, splatScene, splatCam, rtLight, rtDist, splatD, rtShadow, rtScene, rtReflect, rtRay, rtRay2, rtAO, rtAO2, rtVol, rtVol2, rtSt, rtSt2, bl = [], mats = {}, reflCam = new THREE.PerspectiveCamera();
export const reflU = { tRefl: { value: null }, uReflM: { value: new THREE.Matrix4() } };

R.volReady = () => !!(R.q.vol && R.fx.vol > 0);
export function initRender(canvas, qi) {
  const r = R.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false });
  r.autoClear = false; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = false; R.setQ(qi);
  U.uNoise.value = noiseTex();
  rtLight = RT(LMN, LMN); rtDist = RT(LMN, LMN); U.uLightMap.value = rtLight.texture; U.uDisturb.value = rtDist.texture;
  splatGeo = new THREE.InstancedBufferGeometry(); splatGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); splatGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const mkA = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAXL * 4), 4); a.setUsage(THREE.DynamicDrawUsage); splatGeo.setAttribute(n, a); return a; }; splatGeo.p = mkA('iP'); splatGeo.c = mkA('iC');
  const mkS = fs => new THREE.ShaderMaterial({ vertexShader: `attribute vec4 iP,iC; uniform vec4 uX; varying vec2 v; varying vec4 vC; void main(){ v=position.xy; vC=iC; vec2 w=iP.xy+position.xy*iP.z; gl_Position=vec4((w-uX.xy)*uX.z*2.*vec2(1.,1.),0.,1.); }`, fragmentShader: `varying vec2 v; varying vec4 vC; void main(){ float d=1.-min(dot(v,v),1.); ${fs} }`, uniforms: { uX: U.uLightXf }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true });
  splat = new THREE.Mesh(splatGeo, mkS('gl_FragColor=vec4(vC.rgb*d*d*(.4+.6*d),1.);')); splatD = mkS('gl_FragColor=vec4(v*d*vC.x,d*vC.y,d*vC.z);'); splatD.uniforms.uX = U.uLightXf; splat.matL = splat.material; splat.frustumCulled = false;
  splatScene = new THREE.Scene(); splatScene.add(splat); splatCam = new THREE.Camera();

  mats.pre = pass(`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.); float ws=0.; for(int i=0;i<4;i++){ vec2 o=vec2(float(i&1),float(i>>1))-.5; vec3 s=min(texture2D(t,vUv+o*px*2.).rgb,vec3(24.)); float w=1./(1.+max(s.r,max(s.g,s.b))); c+=s*w; ws+=w; } c/=ws; float b=max(c.r,max(c.g,c.b)); float k=smoothstep(.95,2.4,b); gl_FragColor=vec4(c*k,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
  mats.down = pass(`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,vUv).rgb*4.; c+=texture2D(t,vUv+px*vec2(-1.,-1.)).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb+texture2D(t,vUv+px).rgb; gl_FragColor=vec4(c/8.,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
  mats.up = pass(`uniform sampler2D t,b; uniform vec2 px; uniform float k; void main(){ vec3 c=texture2D(t,vUv+px*vec2(-1.,0.)).rgb*2.+texture2D(t,vUv+px*vec2(1.,0.)).rgb*2.+texture2D(t,vUv+px*vec2(0.,1.)).rgb*2.+texture2D(t,vUv+px*vec2(0.,-1.)).rgb*2.; c+=texture2D(t,vUv+px*.7).rgb+texture2D(t,vUv-px*.7).rgb+texture2D(t,vUv+px*vec2(.7,-.7)).rgb+texture2D(t,vUv+px*vec2(-.7,.7)).rgb; gl_FragColor=vec4(texture2D(b,vUv).rgb+c/12.*k,1.); }`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
  mats.ray = pass(`uniform sampler2D t; uniform vec2 c; uniform float asp; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } void main(){ vec2 d=(c-vUv)/26.; vec2 p=vUv+d*h(gl_FragCoord.xy); vec3 s=vec3(0.); float w=1.,ws=0.; for(int i=0;i<26;i++){ vec2 q=clamp(p,0.,1.); vec2 e=(q-c)*vec2(asp,1.); s+=texture2D(t,q).rgb*w*smoothstep(1.1,.0,length(e)); ws+=w; w*=.955; p+=d; } gl_FragColor=vec4(s/ws,1.); }`, { t: { value: null }, c: { value: new THREE.Vector2() }, asp: { value: 1 } });
  const GLZ = 'uniform sampler2D dp; uniform vec2 nf; float lin(vec2 u){ float z=texture2D(dp,u).r; return nf.x*nf.y/(nf.y-z*(nf.y-nf.x)); } float hh(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }\n';
  // 環境遮蔽：由深度重建位置，螺旋取樣
  mats.ao = pass(GLZ + `uniform vec2 px,tf; vec3 P(vec2 u){ float z=lin(u); return vec3((u*2.-1.)*tf*z,z); }
    void main(){ vec3 p=P(vUv); if(p.z>70.){ gl_FragColor=vec4(1.); return; } vec3 a=P(vUv+vec2(px.x,0.))-p, b=p-P(vUv-vec2(px.x,0.)), c=P(vUv+vec2(0.,px.y))-p, d=p-P(vUv-vec2(0.,px.y)); vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d)); if(n.z>0.) n=-n;
     float R=.75, o=0., j=hh(gl_FragCoord.xy)*6.283; float sr=clamp(R/p.z/tf.y*.5,.004,.12); for(int i=0;i<11;i++){ float k=(float(i)+.5)/11., g=j+float(i)*2.39996; vec2 u=vUv+vec2(cos(g)*tf.y/tf.x,sin(g))*sr*sqrt(k); vec3 v=P(u)-p; float l=dot(v,v); o+=max(0.,dot(v,n)-.035-p.z*.0010)/(l+.05)*smoothstep(R*R*2.6,.0,l); }
     gl_FragColor=vec4(vec3(clamp(1.-o*.21,0.,1.)),1.); }`, { dp: { value: null }, nf: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, tf: { value: new THREE.Vector2() } });
  mats.aob = pass(GLZ + `uniform sampler2D t; uniform vec2 px; void main(){ float z=lin(vUv),s=0.,w=0.; for(int i=-3;i<=3;i++){ vec2 u=vUv+px*float(i); float g=exp(-float(i*i)*.16)*step(abs(lin(u)-z),.35+z*.01); s+=texture2D(t,u).r*g; w+=g; } gl_FragColor=vec4(vec3(s/max(w,.001)),1.); }`, { dp: { value: null }, nf: { value: new THREE.Vector2() }, t: { value: null }, px: { value: new THREE.Vector2() } });
  // 體積光：地表薄霧、月光束、燈火與招式的光暈
  mats.vol = pass(GLZ + GL_LIGHT + `uniform mat4 ivp; uniform vec3 cp,uKeyDir,uKeyCol,uMist; uniform sampler2D uNoise; uniform float uTime,uDark,amt,asp; uniform vec4 uWind;
    void main(){ vec4 h=ivp*vec4(vUv*2.-1.,texture2D(dp,vUv).r*2.-1.,1.); vec3 w=h.xyz/h.w, rd=w-cp; float L=length(rd); rd/=L; float top=4.6, t0=cp.y>top?(cp.y-top)/max(-rd.y,1e-3):0.3, t1=min(L,t0+30.); if(rd.y>=0.&&cp.y>top||t1<=t0){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
      const int N=14; float dt=(t1-t0)/float(N), j=hh(gl_FragCoord.xy), T=1.; vec3 S=vec3(0.); vec2 kd=uKeyDir.xz/max(uKeyDir.y,.25);
      for(int i=0;i<N;i++){ vec3 p=cp+rd*(t0+dt*(float(i)+j)); float y=max(p.y,0.); vec2 q=p.xz; float n=texture2D(uNoise,q*.034+vec2(uTime*.010,uTime*.004)+y*.05).r*.65+texture2D(uNoise,q*.088-uWind.xy*uTime*.012).r*.45; float d=exp(-y*1.05)*smoothstep(.40,.82,n)*.135+exp(-y*.55)*.010; d*=amt;
        vec2 g=q-kd*y; float cl=texture2D(uNoise,g*.010-uTime*.0045).r, lf=texture2D(uNoise,g*.052+uTime*.0016).r; float sh=smoothstep(.40,.56,cl)*smoothstep(.50,.66,lf); vec3 l=lmap(q); l*=smoothstep(.0,.9,max(l.r,max(l.g,l.b)))*exp(-y*.42)*1.35; vec3 e=(uMist*(.22+.10*sh)+uKeyCol*vec3(.50,.72,1.25)*sh*(.20+.30*y))*(1.-uDark*.85)+l*(.8+2.2*exp(-y*1.3)*step(.02,d));
        float a=1.-exp(-d*dt); S+=T*(e*a+l*.0050*dt*exp(-y*.5)+uKeyCol*sh*.0034*dt*(1.-uDark)*smoothstep(4.6,2.2,y)); T*=1.-a; }
      gl_FragColor=vec4(S,T); }`, { dp: { value: null }, nf: { value: new THREE.Vector2() }, ivp: { value: new THREE.Matrix4() }, cp: { value: new THREE.Vector3() }, asp: { value: 1 }, amt: { value: 1 }, uMist: { value: R.mistCol }, uKeyDir: U.uKeyDir, uKeyCol: U.uKeyCol, uNoise: U.uNoise, uTime: U.uTime, uDark: U.uDark, uWind: U.uWind, uLightMap: U.uLightMap, uLightXf: U.uLightXf });
  mats.vb = pass(`uniform sampler2D t; uniform vec2 px; void main(){ vec4 s=vec4(0.); float w=0.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ float g=exp(-float(x*x+y*y)*.22); s+=texture2D(t,vUv+px*vec2(float(x),float(y)))*g; w+=g; } gl_FragColor=s/w; }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
  // 橫向光條（變形鏡頭感）
  mats.st = pass(`uniform sampler2D t; uniform float px,k; void main(){ vec3 s=vec3(0.); float w=0.; for(int i=-9;i<=9;i++){ float g=exp(-abs(float(i))*.26); vec3 c=texture2D(t,vUv+vec2(float(i)*px,0.)).rgb; s+=max(c-k,0.)*g; w+=g; } gl_FragColor=vec4(s/w,1.); }`, { t: { value: null }, px: { value: 0 }, k: { value: 1 } });
  mats.final = pass(GLZ + `
    uniform sampler2D tAO,tVol,tSt; uniform float rim,ao,vol,streak; uniform vec3 rimC; uniform vec2 rimD;
    uniform sampler2D t,b,b1,b2,ry,nz; uniform vec2 res; uniform float time,exposure,bloom,ray,sat,contrast,vig,tilt,ca,radial,speed,impact,inv,flash,fade,bars,hurt,frost,desat; uniform vec3 sTint,hTint,flashCol,fadeCol; uniform vec2 ctr; uniform vec4 wv[4];
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    vec3 tone(vec3 x){ x*=.90; vec3 a=x*(2.2*x+.36),d=x*(2.2*x+.92)+.28; vec3 c=clamp(a/d,0.,1.); float m=max(x.r,max(x.g,x.b))+1e-4; float ml=m*(2.2*m+.36)/(m*(2.2*m+.92)+.28); vec3 hp=x/m*ml; return mix(c,hp,.34*smoothstep(1.6,.2,m)); }
    vec3 surf(vec3 c,vec2 uv){ float lu=max(c.r,max(c.g,c.b)); if(ao>.001){ float a=texture2D(tAO,uv).r; a=mix(a,1.,smoothstep(.7,1.9,lu)); c*=mix(vec3(1.),mix(vec3(.10,.07,.20),vec3(1.),a),ao); }
      if(rim>.001){ float z=lin(uv); vec2 e=rimD*res.y/900./res; float g=min(lin(uv+e),lin(uv+e*.55)+.0)-z; float r=smoothstep(.30,1.1,g)*smoothstep(90.,30.,z)*(1.-smoothstep(1.2,2.6,lu)); c+=rimC*(c*1.15+.045)*r*rim; }
      if(vol>.001){ vec4 v=texture2D(tVol,uv); c=mix(c,c*v.a+v.rgb,vol); } return c; }
    void main(){
      vec2 uv=vUv; float asp=res.x/res.y; vec2 off=vec2(0.);
      for(int i=0;i<4;i++){ vec4 w=wv[i]; if(w.w<=0.) continue; vec2 d=(uv-w.xy)*vec2(asp,1.); float l=length(d); float k=exp(-pow((l-w.z)*22.,2.)); off-=normalize(d+1e-5)*k*w.w/vec2(asp,1.); }
      uv+=off; vec2 dc=uv-ctr; float cl=length(off)*3.+ca*dot(vUv-.5,vUv-.5)*1.6;
      vec3 c;
      if(radial>.002){ c=vec3(0.); float j=h(gl_FragCoord.xy); for(int i=0;i<10;i++){ float s=1.-radial*(float(i)+j)/10.*smoothstep(.0,.5,length(dc)); c+=texture2D(t,ctr+dc*s).rgb; } c/=10.; }
      else if(cl>.0004){ vec2 e=normalize(vUv-.5+1e-5)*cl*.02; c=vec3(texture2D(t,uv+e).r,texture2D(t,uv).g,texture2D(t,uv-e).b); }
      else c=texture2D(t,uv).rgb;
      c=surf(c,uv); float ty=abs(vUv.y-.46); float tb=smoothstep(.27,.56,ty)*tilt; if(tb>.01){ vec3 s=surf(texture2D(b2,uv).rgb,uv); c=mix(c,s,tb); }
      vec3 bb=texture2D(b,uv).rgb; c+=bb*bloom*.32; c+=texture2D(ry,uv).rgb*ray; c+=texture2D(tSt,uv).rgb*streak*bloom*vec3(.42,.52,.80);
      c*=exposure; float lu=dot(c,vec3(.3,.55,.15)); c=mix(c*sTint,c*hTint,smoothstep(.05,.9,lu));
      c=tone(c); float g=dot(c,vec3(.3,.59,.11)); c=mix(vec3(g),c,sat*(1.-desat)); c=mix(vec3(.18),c,contrast); c=max(c,0.);
      vec2 q=(vUv-.5)*vec2(mix(1.,asp,.35),1.); float v=dot(q,q); c*=1.-vig*smoothstep(.12,.85,v*1.6);
      if(hurt>.001){ float e=smoothstep(.10,.55,v*(1.+.25*sin(time*9.))); c=mix(c,vec3(.55,.0,.03),e*hurt); }
      if(frost>.001){ float e=smoothstep(.12,.5,v+texture2D(nz,vUv*2.).r*.1-.05); c=mix(c,vec3(.6,.85,1.),e*frost*.6); }
      if(speed>.001){ vec2 p=(vUv-ctr)*vec2(asp,1.); float a=atan(p.y,p.x),l=length(p); float tt=floor(time*24.); float n=texture2D(nz,vec2(a*2.6+tt*.37,tt*.13)).b; float s=smoothstep(.62-.10*speed,.70,n)*smoothstep(.42-.18*speed,.95,l); c=mix(c,vec3(1.),s*speed*.85); }
      if(impact>.001){ float l=dot(c,vec3(.33)); vec2 p=(vUv-ctr)*vec2(asp,1.); float a=atan(p.y,p.x); float n=texture2D(nz,vec2(a*3.,floor(time*30.)*.17)).b; float k=smoothstep(.32,.40,l+(n-.5)*.35*smoothstep(.1,.9,length(p))); k=mix(k,1.-k,inv); c=mix(c,mix(vec3(.02,.0,.04),vec3(1.,.99,.95),k),impact); }
      c=mix(c,flashCol,flash);
      c=pow(c,vec3(1./2.2)); c+=(h(vUv*res+time)-.5)*.022;
      c=mix(c,fadeCol,fade); c*=step(bars,vUv.y)*step(vUv.y,1.-bars);
      gl_FragColor=vec4(c,1.);
    }`, Object.fromEntries(['t', 'b', 'b1', 'b2', 'ry', 'nz', 'dp', 'tAO', 'tVol', 'tSt'].map(k => [k, { value: null }]).concat([['nf', { value: new THREE.Vector2() }], ['rimC', U.uRimCol], ['rimD', { value: new THREE.Vector2(1.3, 2.1) }], ['ao', { value: 0 }], ['vol', { value: 0 }], ['rim', { value: 0 }], ['streak', { value: 0 }], ['res', { value: new THREE.Vector2() }], ['wv', { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }], ['time', { value: 0 }], ['ctr', { value: R.fx.center }], ['sTint', { value: R.fx.shadowTint }], ['hTint', { value: R.fx.hiTint }], ['flashCol', { value: R.fx.flashCol }], ['fadeCol', { value: R.fx.fadeCol }], ['inv', { value: 0 }]], ['exposure', 'bloom', 'ray', 'sat', 'contrast', 'vig', 'tilt', 'ca', 'radial', 'speed', 'impact', 'flash', 'fade', 'bars', 'hurt', 'frost', 'desat'].map(k => [k, { value: 0 }]))));
  resize(); addEventListener('resize', resize);
}
R.setQ = i => { R.qi = clamp(i, 0, 3); R.q = QUALITY[R.qi]; if (rtScene) resize(); };

export function resize() {
  const cw = innerWidth || 800, ch = innerHeight || 600, dpr = Math.min(devicePixelRatio || 1, R.q.dpr); let s = dpr * R.q.scale * R.dyn;
  s = Math.min(s, Math.sqrt((R.qi >= 3 ? 8.4e6 : 3.8e6) / (cw * ch))); s = Math.max(s, 260 / Math.min(cw, ch)); const w = Math.max(1, Math.round(cw * s)), h = Math.max(1, Math.round(ch * s)); // 長寬一起縮放，直式畫面才不會變形
  R.w = w; R.h = h; R.cw = cw; R.ch = ch; R.renderer.setPixelRatio(1); R.renderer.setSize(w, h, false);
  for (const r of [rtShadow, rtScene, rtReflect, rtRay, rtRay2, rtAO, rtAO2, rtVol, rtVol2, rtSt, rtSt2, ...bl.flat()]) r && (r.depthTexture && r.depthTexture.dispose(), r.dispose());
  rtScene = RT(w, h, { depthBuffer: true, samples: R.q.msaa }); rtScene.depthTexture = new THREE.DepthTexture(Math.max(1, w | 0), Math.max(1, h | 0), THREE.UnsignedIntType); { const n = { type: THREE.UnsignedByteType }; rtAO = R.q.ao ? RT(w * .5, h * .5, n) : null; rtAO2 = R.q.ao ? RT(w * .5, h * .5, n) : null; rtVol = R.q.vol ? RT(w * .25, h * .25) : null; rtVol2 = R.q.vol ? RT(w * .25, h * .25) : null; rtSt = RT(w / 8, h / 8); rtSt2 = RT(w / 8, h / 8); } rtShadow = RT(w * R.q.shadow, h * R.q.shadow, { type: THREE.UnsignedByteType }); rtReflect = RT(w * .5, h * .5, { depthBuffer: true });
  rtRay = RT(w / 4, h / 4); rtRay2 = RT(w / 4, h / 4); bl = []; let bw = w / 2, bh = h / 2; for (let i = 0; i < R.q.bloom; i++) { bl.push([RT(bw, bh), RT(bw, bh)]); bw /= 2; bh /= 2; if (bw < 8 || bh < 8) break; }
  U.uShadow.value = rtShadow.texture; U.uScreen.value.set(w, h); reflU.tRefl.value = rtReflect.texture;
  R.camera.aspect = w / h; R.camera.updateProjectionMatrix(); R.onResize && R.onResize();
}

export const addLight = (x, z, col, rad, i = 1) => { if (R.lights.length < MAXL) R.lights.push(x, z, rad, col.r * i, col.g * i, col.b * i); };
export const addDisturb = (x, z, rad, push = 1, wake = 0) => { if (R.disturb.length < MAXL * 5) R.disturb.push(x, z, rad, push, wake); };
export const addWave = (pos, str = .02, speed = .9, life = .7) => { const p = pos.clone().project(R.camera); R.waves.push({ x: p.x * .5 + .5, y: p.y * .5 + .5, t: 0, str, speed, life }); if (R.waves.length > 4) R.waves.shift(); };

function drawSplats() {
  const P = splatGeo.p.array, Cc = splatGeo.c.array, L = R.lights; let n = 0;
  for (let i = 0; i < L.length; i += 6, n++) { P[n * 4] = L[i]; P[n * 4 + 1] = L[i + 1]; P[n * 4 + 2] = L[i + 2]; Cc[n * 4] = L[i + 3]; Cc[n * 4 + 1] = L[i + 4]; Cc[n * 4 + 2] = L[i + 5]; if (n >= MAXL - 1) break; }
  splatGeo.p.needsUpdate = splatGeo.c.needsUpdate = true; splatGeo.instanceCount = n; splat.material = splat.matL; R.renderer.setRenderTarget(rtLight); R.renderer.clear(); R.renderer.render(splatScene, splatCam); L.length = 0;
}
function drawDisturb() {
  const P = splatGeo.p.array, Cc = splatGeo.c.array, L = R.disturb; let n = 0;
  for (let i = 0; i < L.length && n < MAXL - 1; i += 5, n++) { P[n * 4] = L[i]; P[n * 4 + 1] = L[i + 1]; P[n * 4 + 2] = L[i + 2]; Cc[n * 4] = L[i + 3]; Cc[n * 4 + 1] = L[i + 4]; Cc[n * 4 + 2] = 1; }
  splatGeo.p.needsUpdate = splatGeo.c.needsUpdate = true; splatGeo.instanceCount = n; splat.material = splatD; R.renderer.setRenderTarget(rtDist); R.renderer.clear(); R.renderer.render(splatScene, splatCam); L.length = 0;
}

const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _u = new THREE.Vector3(), rM = new THREE.Matrix4(), clr = new THREE.Color();
function drawReflect(cam) {
  const rc = reflCam; cam.updateMatrixWorld(); _p.setFromMatrixPosition(cam.matrixWorld); _t.set(0, 0, -1).transformDirection(cam.matrixWorld).add(_p); _u.set(0, 1, 0).transformDirection(cam.matrixWorld);
  _p.y *= -1; _t.y *= -1; _u.y *= -1; _u.negate(); rc.position.copy(_p); rc.up.set(-_u.x, -_u.y, -_u.z); rc.up.set(0, 1, 0); rc.lookAt(_t); rc.projectionMatrix.copy(cam.projectionMatrix); rc.projectionMatrixInverse.copy(cam.projectionMatrixInverse); rc.updateMatrixWorld(); rc.matrixWorldInverse.copy(rc.matrixWorld).invert();
  rc.layers.set(2); rM.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1); reflU.uReflM.value.copy(rM).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
  R.renderer.setRenderTarget(rtReflect); R.renderer.setClearColor(clr.copy(U.uFogCol.value), 1); R.renderer.clear(); R.renderer.render(R.scene, rc);
}

export function renderFrame(dt, time) {
  const r = R.renderer, cam = R.camera, fx = R.fx; r.info.reset(); U.uTime.value = time; cam.updateMatrixWorld();
  U.uLightXf.value.set(R.focus.x, R.focus.z, 1 / LM, 1); r.setClearColor(0, 0);
  drawDisturb(); drawSplats();
  cam.layers.set(1); r.setRenderTarget(rtShadow); r.clear(); r.render(R.scene, cam);
  if (R.reflectOn && R.q.reflect) drawReflect(cam);
  cam.layers.set(0); r.setRenderTarget(rtScene); r.setClearColor(clr.copy(U.uFogCol.value), 1); r.clear(); r.render(R.scene, cam); r.setClearColor(0, 0);
  // 深度後製
  const src = rtScene.texture, dpt = rtScene.depthTexture, nfx = cam.near, nfy = cam.far, tfy = Math.tan(cam.fov * Math.PI / 360), F0 = mats.final.uniforms;
  F0.dp.value = dpt; F0.nf.value.set(nfx, nfy); F0.rim.value = R.q.vol ? fx.rim : 0;
  if (rtAO && fx.ao > 0) { const a = mats.ao.uniforms; a.dp.value = dpt; a.nf.value.set(nfx, nfy); a.px.value.set(2 / R.w, 2 / R.h); a.tf.value.set(tfy * cam.aspect, tfy); blit(mats.ao, rtAO); const b = mats.aob.uniforms; b.dp.value = dpt; b.nf.value.set(nfx, nfy); b.t.value = rtAO.texture; b.px.value.set(2 / R.w, 0); blit(mats.aob, rtAO2); b.t.value = rtAO2.texture; b.px.value.set(0, 2 / R.h); blit(mats.aob, rtAO); F0.tAO.value = rtAO.texture; F0.ao.value = fx.ao; } else F0.ao.value = 0;
  if (rtVol && fx.vol > 0) { const v = mats.vol.uniforms; v.dp.value = dpt; v.nf.value.set(nfx, nfy); v.ivp.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); v.cp.value.setFromMatrixPosition(cam.matrixWorld); v.amt.value = fx.mist; blit(mats.vol, rtVol2); mats.vb.uniforms.t.value = rtVol2.texture; mats.vb.uniforms.px.value.set(1 / rtVol.width, 1 / rtVol.height); blit(mats.vb, rtVol); F0.tVol.value = rtVol.texture; F0.vol.value = fx.vol; } else F0.vol.value = 0;
  // 泛光
  mats.pre.uniforms.t.value = src; mats.pre.uniforms.px.value.set(1 / R.w, 1 / R.h); blit(mats.pre, bl[0][0]);
  for (let i = 1; i < bl.length; i++) { mats.down.uniforms.t.value = bl[i - 1][0].texture; mats.down.uniforms.px.value.set(1 / bl[i - 1][0].width, 1 / bl[i - 1][0].height); blit(mats.down, bl[i][0]); }
  let last = bl[bl.length - 1][0]; for (let i = bl.length - 2; i >= 0; i--) { mats.up.uniforms.t.value = last.texture; mats.up.uniforms.b.value = bl[i][0].texture; mats.up.uniforms.px.value.set(1.2 / last.width, 1.2 / last.height); mats.up.uniforms.k.value = .92; blit(mats.up, bl[i][1]); last = bl[i][1]; }
  { const m = mats.st.uniforms; m.t.value = bl[Math.min(1, bl.length - 1)][0].texture; m.px.value = 2.2 / rtSt.width; m.k.value = 2.8; blit(mats.st, rtSt2); m.t.value = rtSt2.texture; m.px.value = 7 / rtSt.width; m.k.value = 0; blit(mats.st, rtSt); F0.tSt.value = rtSt.texture; F0.streak.value = fx.streak * .5; }
  // 模糊版場景（景深用）
  mats.down.uniforms.t.value = src; mats.down.uniforms.px.value.set(1.5 / R.w, 1.5 / R.h); blit(mats.down, rtRay2);
  if (fx.ray > .001) { _p.copy(fx.raySrc).project(cam); const vis = _p.z < 1 ? 1 : 0; mats.ray.uniforms.t.value = bl[Math.min(1, bl.length - 1)][0].texture; mats.ray.uniforms.c.value.set(_p.x * .5 + .5, _p.y * .5 + .5); mats.ray.uniforms.asp.value = R.w / R.h; blit(mats.ray, rtRay); mats.final.uniforms.ray.value = fx.ray * vis; } else mats.final.uniforms.ray.value = 0;
  const f = mats.final.uniforms; f.t.value = src; f.b.value = last.texture; f.b2.value = rtRay2.texture; f.ry.value = rtRay.texture; f.nz.value = U.uNoise.value; f.res.value.set(R.w, R.h); f.time.value = time % 100; f.inv.value = fx.impactInv;
  for (const k of ['exposure', 'bloom', 'sat', 'contrast', 'vig', 'tilt', 'ca', 'radial', 'speed', 'impact', 'flash', 'fade', 'bars', 'hurt', 'frost', 'desat']) f[k].value = fx[k]; f.flash.value *= fx.soft; f.radial.value *= fx.soft; f.impact.value *= fx.soft; f.inv.value *= fx.soft > .5 ? 1 : 0;
  for (let i = R.waves.length - 1; i >= 0; i--) { const w = R.waves[i]; w.t += dt; if (w.t > w.life) R.waves.splice(i, 1); }
  for (let i = 0; i < 4; i++) { const w = R.waves[i]; if (w) { const k = w.t / w.life; f.wv.value[i].set(w.x, w.y, .02 + w.t * w.speed, w.str * (1 - k) * (1 - k)); } else f.wv.value[i].set(0, 0, 0, 0); }
  blit(mats.final, null);
}

// 把指定圖層畫到離屏目標（立繪、斬擊特寫）
export function renderLayer(cam, rt, layer = 3) { const r = R.renderer; cam.updateMatrixWorld(); cam.layers.set(layer); r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(R.scene, cam); }
const toneMat = pass(`uniform sampler2D t; uniform float e; void main(){ vec4 c=texture2D(t,vUv); vec3 x=c.rgb*e*.90; vec3 a=x*(2.2*x+.36),d=x*(2.2*x+.92)+.28; gl_FragColor=vec4(pow(clamp(a/d,0.,1.),vec3(1./2.2)),c.a); }`, { t: { value: null }, e: { value: 1 } });
export function snapshot(rt, exposure = 1) { // 讀回成 canvas
  const o = RT(rt.width, rt.height, { type: THREE.UnsignedByteType }), w = rt.width, h = rt.height, buf = new Uint8Array(w * h * 4); toneMat.uniforms.t.value = rt.texture; toneMat.uniforms.e.value = exposure; blit(toneMat, o, true); R.renderer.readRenderTargetPixels(o, 0, 0, w, h, buf); o.dispose();
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); g.putImageData(im, 0, 0); return c;
}
export { RT, rtScene };

// ───── 鏡頭 ─────
export const cam = {
  pos: new THREE.Vector3(0, 18, 14), look: new THREE.Vector3(), fov: 32, dist: 20.5, pitch: .93, yaw: 0, zoom: 1, trauma: 0, kick: new THREE.Vector3(), cine: 0, cPos: new THREE.Vector3(), cLook: new THREE.Vector3(), cFov: 32, roll: 0, shakeOpt: 1,
  shake(v) { this.trauma = Math.min(1, Math.max(this.trauma, v)); },
  update(dt, target, time) {
    this.look.x = damp(this.look.x, target.x, 7, dt); this.look.z = damp(this.look.z, target.z, 7, dt); this.look.y = damp(this.look.y, target.y || 0, 7, dt);
    const asp = R.w / R.h, want = asp < 1 ? lerp(1.18, 1.0, clamp((asp - .45) / .55)) : 1, d = this.dist * this.zoom * want;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch); this.pos.set(this.look.x + Math.sin(this.yaw) * cp * d, this.look.y + sp * d, this.look.z + Math.cos(this.yaw) * cp * d);
    const c = R.camera, k = this.cine; _p.copy(this.pos).lerp(this.cPos, k); _t.copy(this.look).lerp(this.cLook, k); _t.y += .4 * (1 - k);
    this.trauma = Math.max(0, this.trauma - dt * 1.5); const s = this.trauma * this.trauma * this.shakeOpt, n = (a) => perlinTile(time * 19 + a * 31.7, a * 7.3, 256, 256, 9) * 2;
    _p.x += n(1) * s * .9; _p.y += n(2) * s * .7; _p.z += n(3) * s * .9; _t.x += n(4) * s * .5; _t.z += n(5) * s * .5; _p.add(this.kick); this.kick.multiplyScalar(Math.exp(-14 * dt));
    c.position.copy(_p); c.up.set(0, 1, 0); c.lookAt(_t); c.rotateZ(this.roll + n(6) * s * .05); const f = lerp(this.fov, this.cFov, k); if (Math.abs(c.fov - f) > .001) { c.fov = f; c.updateProjectionMatrix(); }
    R.focus.copy(_t); if (k > .5) R.focus.lerp(target, 1);
  },
};
