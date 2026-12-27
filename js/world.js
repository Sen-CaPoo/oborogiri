// 世界：六個關卡的地面、植被、建物、天空、霧與天候
import * as THREE from 'three';
import { U, shared, toonSet, toonMesh, GL_LIGHT, GL_FOG } from './shaders.js';
import { R, addLight, reflU, cam } from './render.js';
import { Sculpt, mergeGeos, solid, lock, surf, C, makeGeo } from './sdf.js';
import { TAU, PI, RNG, hash2, lerp, clamp, smooth } from './util.js';
import { tree, pine, torii, lantern, rock, hokora, pillar, leafTex } from './props.js';

const col = h => new THREE.Color(h), L3 = (a, b, t) => a.clone().lerp(b, t);
export const STAGES = [
  {
    id: 'maple', name: '楓月參道', sub: '第一夜', desc: '紅葉覆蓋的神社參道。碎月之夜，百鬼從鳥居彼端湧來。',
    key: '#a9bfff', keyI: 1.0, ambA: '#5a6fae', ambB: '#40325e', rim: '#8fb4ff', rimI: 1.7, fog: '#0c1838', sky: ['#060a22', '#142a66', '#4a5fa8'], moon: '#fff2d8', mist: '#4a66b8', mistI: .30, shaft: '#8fb0ff', grade: [[.95, .98, 1.10], [1.05, 1.0, .94]],
    dawn: { key: '#ffd0a0', ambA: '#a88ab8', ambB: '#8a5a62', rim: '#ffc890', fog: '#c87a68', sky: ['#3a4a90', '#e88a78', '#ffd8a0'], mist: '#ffb890' },
    weather: 'leaf', grass: ['#1c3a38', '#4f8a5c', '#a8c86a'], props: 'maple',
  },
  {
    id: 'snow', name: '凍月古戰場', sub: '第二夜', desc: '百年前全滅的軍勢仍在雪中行軍，斷刀與軍旗替他們記著名字。',
    key: '#c4d6ff', keyI: .74, ambA: '#5f78b8', ambB: '#48487c', rim: '#cfe6ff', rimI: 1.25, mistV: .8, fog: '#14244a', sky: ['#081230', '#24447e', '#86a8d8'], moon: '#f0f8ff', mist: '#8aa8e0', mistI: .26, shaft: '#cfe4ff', grade: [[.94, .99, 1.10], [1.02, 1.01, .98]],
    dawn: { key: '#ffe0c0', ambA: '#c0a8c8', ambB: '#a07a8a', rim: '#ffd8b0', fog: '#e0a898', sky: ['#5a78b8', '#f0b0a0', '#ffe8c0'], mist: '#ffe0d0' },
    weather: 'snow', grass: ['#5a6a8a', '#a8b4c8', '#f0f4ff'], props: 'snow',
  },
  {
    id: 'moonsea', name: '月之海', sub: '終夜', desc: '墜落的月亮化成淺海，彼岸花沿著倒影盛開。朧在海的中央等著。',
    key: '#cfc4ff', keyI: .95, ambA: '#5c58a8', ambB: '#4a2c62', rim: '#b8b0ff', rimI: 1.7, mistV: .32, fog: '#0c0a2c', sky: ['#05041a', '#231a64', '#8a5cb8'], moon: '#f4ecff', mist: '#6a5ad0', mistI: .16, shaft: '#b0a0ff', grade: [[.98, .95, 1.10], [1.04, .99, .98]],
    dawn: { key: '#ffd8c8', ambA: '#b088c0', ambB: '#985a7a', rim: '#ffd0c8', fog: '#d8789a', sky: ['#4a4aa8', '#f08a9a', '#ffe0b8'], mist: '#ffb8c8' },
    weather: 'petal', grass: null, props: 'moonsea', water: 1,
  },
  {
    id: 'bamboo', name: '幽竹迷徑', sub: '第二夜', desc: '風一吹就換了方向的竹林。走進來的人，都以為自己還在往前。',
    key: '#b4f0d8', keyI: .92, ambA: '#3f7e86', ambB: '#264a58', rim: '#8affd0', rimI: 1.6, fog: '#07211f', sky: ['#031210', '#0e3c3a', '#3a9080'], moon: '#eafff2', mist: '#48b898', mistI: .34, shaft: '#a0ffdc', grade: [[.92, 1.03, 1.02], [1.0, 1.03, .96]],
    dawn: { key: '#fff0b0', ambA: '#8ab09a', ambB: '#6a7a5a', rim: '#f0ffb8', fog: '#c0b878', sky: ['#4a86a0', '#b8d090', '#fff4b8'], mist: '#e8f0a8' },
    weather: 'firefly', wx: ['#b8ff70', '#6affc0'], grass: ['#0d3426', '#2c8450', '#a0dc6c'], props: 'bamboo', puddle: 1,
  },
  {
    id: 'sakura', name: '千本夜櫻', sub: '第四夜', desc: '一夜盛開的千株櫻樹，底下埋著千年的宴席。九條尾巴正在樹後等你入座。',
    key: '#ffd4ea', keyI: 1.0, ambA: '#7c62b4', ambB: '#5c3468', rim: '#ffb4e4', rimI: 1.7, fog: '#20103a', sky: ['#0c0726', '#3c2070', '#b468a8'], moon: '#fff0f6', mist: '#a868c8', mistI: .24, shaft: '#ffb8e4', grade: [[1.0, .95, 1.08], [1.05, .99, 1.0]],
    dawn: { key: '#ffe0d0', ambA: '#c898c8', ambB: '#a86a88', rim: '#ffe0e0', fog: '#f0a0b0', sky: ['#6a78c8', '#ffb0c0', '#fff0d8'], mist: '#ffd0dc' },
    weather: 'sakura', wx: ['#ff9ccc', '#ffe0ee'], grass: ['#26284a', '#5c7490', '#eab0d0'], props: 'sakura', puddle: 1,
  },
  {
    id: 'inferno', name: '羅生業火', sub: '第五夜', desc: '羅生門倒塌之後，地獄就露出了地面。火河旁開滿了無人認領的彼岸花。',
    key: '#ffb498', keyI: .84, ambA: '#8a3c40', ambB: '#481a2c', rim: '#ff8c54', rimI: 1.9, mistV: .7, fog: '#26080c', sky: ['#100206', '#4c0e12', '#d0481e'], moon: '#ffb488', mist: '#b83c20', mistI: .20, shaft: '#ff8a50', grade: [[1.08, .94, .94], [1.06, 1.0, .92]],
    dawn: { key: '#ffe0b0', ambA: '#c08a80', ambB: '#8a5058', rim: '#ffd8a0', fog: '#e09068', sky: ['#5a5a98', '#f09070', '#ffe0a0'], mist: '#ffc0a0' },
    weather: 'ember', wx: ['#ff7a20', '#ffd060'], grass: null, props: 'inferno', lava: 1,
  },
];

// ───── 手繪感地面貼圖 ─────
function tileCanvas(N, fn) { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); const wrap = (x, y, r, f) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const X = x + i * N, Y = y + j * N; if (X > -r && X < N + r && Y > -r && Y < N + r) { g.save(); g.translate(X, Y); f(g); g.restore(); } } }; fn(g, N, wrap); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t; }
export function mapleLeaf(g, r) { g.beginPath(); const n = 7; for (let i = 0; i < n; i++) { const a = -PI / 2 + (i - 3) * .62, l = r * [.45, .72, .92, 1, .92, .72, .45][i], a0 = a - .30, a1 = a + .30; if (!i) g.moveTo(Math.cos(a0) * r * .32, Math.sin(a0) * r * .32); else g.lineTo(Math.cos(a0) * r * .30, Math.sin(a0) * r * .30); g.quadraticCurveTo(Math.cos(a - .14) * l * .72, Math.sin(a - .14) * l * .72, Math.cos(a) * l, Math.sin(a) * l); g.quadraticCurveTo(Math.cos(a + .14) * l * .72, Math.sin(a + .14) * l * .72, Math.cos(a1) * r * .30, Math.sin(a1) * r * .30); } g.lineTo(r * .03, r * .75); g.lineTo(-r * .03, r * .75); g.closePath(); }
const strokes = (g, wrap, rng, N, n, cols, len, wid, ang = .3, al = .5) => { for (let i = 0; i < n; i++) { const x = rng.next() * N, y = rng.next() * N, l = len * (.5 + rng.next()), w = wid * (.4 + rng.next()), a = rng.range(-ang, ang), c = rng.pick(cols), o = al * (.4 + rng.next() * .6), b = rng.range(-.3, .3) * l; wrap(x, y, l, g => { g.rotate(a); g.globalAlpha = o; g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(-l / 2, 0); g.quadraticCurveTo(0, b, l / 2, 0); g.stroke(); }); } g.globalAlpha = 1; };
function slabs(g, N, wrap, rng, cols, gap, hi, lo) {
  const rows = 5, H = N / rows; g.fillStyle = gap; g.fillRect(0, 0, N, N);
  for (let r = 0; r < rows; r++) { let x = (r % 2) * 90; const end = x + N; while (x < end - 40) { let w = Math.min(rng.range(150, 290), end - x); if (end - x - w < 120) w = end - x; const X = x, W = w - 12, Hh = H - 12, base = rng.pick(cols), s = rng.int(0, 999); for (const ox of [0, -N]) { g.save(); g.translate(X + ox + 6, r * H + 6); const q = new RNG(s), j = () => q.range(-7, 7); g.beginPath(); g.moveTo(16 + j(), 4 + j() * .5); g.lineTo(W - 16 + j(), 3 + j() * .5); g.quadraticCurveTo(W, 4, W - 2 + j() * .4, 20); g.lineTo(W - 3 + j() * .5, Hh - 18); g.quadraticCurveTo(W, Hh, W - 20, Hh - 2 + j() * .4); g.lineTo(18 + j(), Hh - 2 + j() * .4); g.quadraticCurveTo(0, Hh, 2, Hh - 18); g.lineTo(3 + j() * .4, 20); g.quadraticCurveTo(0, 4, 16, 4); g.closePath(); g.fillStyle = base; g.fill(); g.save(); g.clip(); for (let i = 0; i < 26; i++) { g.globalAlpha = .12 + q.next() * .16; g.strokeStyle = q.next() < .5 ? hi : lo; g.lineWidth = 4 + q.next() * 16; g.beginPath(); const y = q.next() * Hh, xx = q.next() * W; g.moveTo(xx, y); g.lineTo(xx + q.range(20, 90), y + q.range(-8, 8)); g.stroke(); } g.globalAlpha = .75; g.strokeStyle = hi; g.lineWidth = 6; g.beginPath(); g.moveTo(4, Hh - 8); g.lineTo(5, 6); g.lineTo(W - 10, 5); g.stroke(); g.globalAlpha = .8; g.strokeStyle = lo; g.lineWidth = 9; g.beginPath(); g.moveTo(W - 2, 8); g.lineTo(W - 2, Hh - 2); g.lineTo(8, Hh - 1); g.stroke(); if (q.next() < .45) { g.globalAlpha = .8; g.lineWidth = 2.6; g.beginPath(); let cx = q.next() * W, cy = 0; g.moveTo(cx, cy); for (let k = 0; k < 5; k++) { cx += q.range(-24, 24); cy += Hh / 5; g.lineTo(cx, cy); } g.stroke(); } g.restore(); g.restore(); } x += w; } }
}
// 森林系地面：底色、筆觸與落葉顏色不同，走法相同
const softLeaf = (g, r) => { g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r * .26, 0, 0, r); g.quadraticCurveTo(-r * .26, 0, 0, -r); g.closePath(); }, petalShape = (g, r) => { g.beginPath(); g.moveTo(0, r * .7); g.quadraticCurveTo(r * .75, 0, r * .22, -r * .62); g.lineTo(0, -r * .40); g.lineTo(-r * .22, -r * .62); g.quadraticCurveTo(-r * .75, 0, 0, r * .7); g.closePath(); };
const woods = (seed, base, wide, fine, leaves, shape, n, s0, s1) => () => tileCanvas(1024, (g, N, wrap) => { const r = new RNG(seed); g.fillStyle = base; g.fillRect(0, 0, N, N); strokes(g, wrap, r, N, 420, wide, 150, 34, .5, .5); strokes(g, wrap, r, N, 700, fine, 34, 4, 2.4, .6); for (let i = 0; i < n; i++) { const s = r.range(s0, s1), a = r.next() * TAU, c = r.pick(leaves), sx = r.range(.55, 1); wrap(r.next() * N, r.next() * N, 30, g => { g.rotate(a); g.scale(1, sx); g.translate(2, 3); g.fillStyle = 'rgba(8,12,24,.45)'; shape(g, s); g.fill(); g.translate(-2, -3); g.fillStyle = c; shape(g, s); g.fill(); }); } });
const paved = (seed, cols, gap, hi, lo, moss, leaves, shape, n) => () => tileCanvas(1024, (g, N, wrap) => { const r = new RNG(seed); slabs(g, N, wrap, r, cols, gap, hi, lo); if (moss) strokes(g, wrap, r, N, 170, moss, 46, 16, 3, .55); for (let i = 0; i < n; i++) { const s = r.range(8, 16), a = r.next() * TAU, c = r.pick(leaves); wrap(r.next() * N, r.next() * N, 30, g => { g.rotate(a); g.fillStyle = c; shape(g, s); g.fill(); }); } });
const GROUND = {
  bamboo: [woods(34, '#22443c', ['#1c3a36', '#2c5446', '#386650', '#1e3e3c', '#46785a'], ['#4e8a62', '#1a3432', '#62a070'], ['#8aa84a', '#b8b860', '#5c8a48', '#d0c878'], softLeaf, 210, 12, 24), paved(38, ['#56706c', '#617c76', '#4c6664', '#6a8680'], '#142c2a', '#9cc0b4', '#2a4442', ['#3c7a52', '#2c6446', '#5a9a5e'], ['#a0b858', '#c8c470'], softLeaf, 40)],
  sakura: [woods(44, '#383a5c', ['#30325a', '#464a70', '#54587c', '#343660', '#5e6484'], ['#6a7090', '#2c2e52', '#7a80a0'], ['#ff9cc8', '#ffc4de', '#f07aae', '#ffe0ee', '#e06a9c'], petalShape, 420, 6, 13), paved(48, ['#706c8c', '#7c7898', '#666282', '#8682a2'], '#2a2444', '#b4aed0', '#40385e', null, ['#ff9cc8', '#ffc4de', '#ffe0ee'], petalShape, 150)],
  inferno: [woods(54, '#2c1a20', ['#24141a', '#3a2228', '#4a2a2c', '#28161e', '#543230'], ['#5c3634', '#1c0e14', '#6a3e36'], ['#120a10', '#6a2a20', '#180c12'], softLeaf, 60, 5, 11), paved(58, ['#4a3a40', '#554248', '#40323a', '#5e4a4c'], '#180a0e', '#8a6460', '#2a181e', null, ['#1a0c10'], softLeaf, 20)],
  maple: [N => tileCanvas(1024, (g, N, wrap) => { const r = new RNG(4); g.fillStyle = '#34484a'; g.fillRect(0, 0, N, N); strokes(g, wrap, r, N, 420, ['#2a3c42', '#3d5450', '#46604f', '#2f4449', '#54705a'], 150, 34, .5, .5); strokes(g, wrap, r, N, 700, ['#5c7a5c', '#263a40', '#6a8a62', '#33505a'], 34, 4, 2.4, .6); for (let i = 0; i < 60; i++) wrap(r.next() * N, r.next() * N, 20, g => { const s = r.range(4, 12); g.fillStyle = '#22323a'; g.beginPath(); g.ellipse(2, 3, s, s * .7, 0, 0, TAU); g.fill(); g.fillStyle = '#6c7c88'; g.beginPath(); g.ellipse(0, 0, s, s * .7, 0, 0, TAU); g.fill(); }); for (let i = 0; i < 150; i++) { const s = r.range(9, 20), a = r.next() * TAU, c = r.pick(['#c43c2a', '#de6a2c', '#8c2826', '#d89a3c', '#a83028', '#e8844a']), sx = r.range(.45, 1); wrap(r.next() * N, r.next() * N, 30, g => { g.rotate(a); g.scale(1, sx); g.translate(2, 4); g.fillStyle = 'rgba(12,20,30,.55)'; mapleLeaf(g, s); g.fill(); g.translate(-2, -4); g.fillStyle = c; mapleLeaf(g, s); g.fill(); g.strokeStyle = 'rgba(255,200,140,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, s * .5); g.lineTo(0, -s * .8); g.stroke(); }); } }),
  () => tileCanvas(1024, (g, N, wrap) => { const r = new RNG(8); slabs(g, N, wrap, r, ['#6b7688', '#76818f', '#616c80', '#7d8794', '#6f7a86'], '#26343a', '#a4b0c0', '#3c4658'); strokes(g, wrap, r, N, 130, ['#4a6a50', '#3a5848', '#5c7c56'], 40, 14, 3, .5); for (let i = 0; i < 46; i++) { const s = r.range(10, 19), a = r.next() * TAU, c = r.pick(['#c43c2a', '#de6a2c', '#d89a3c', '#a83028']); wrap(r.next() * N, r.next() * N, 30, g => { g.rotate(a); g.translate(2, 4); g.fillStyle = 'rgba(12,20,30,.5)'; mapleLeaf(g, s); g.fill(); g.translate(-2, -4); g.fillStyle = c; mapleLeaf(g, s); g.fill(); }); } })],
  snow: [() => tileCanvas(1024, (g, N, wrap) => { const r = new RNG(14); g.fillStyle = '#c3d2ec'; g.fillRect(0, 0, N, N); strokes(g, wrap, r, N, 300, ['#aebfe2', '#d6e2f6', '#b9c9e8', '#e6eefb', '#a2b4dc'], 210, 44, .25, .42); strokes(g, wrap, r, N, 150, ['#f4f8ff', '#96aad6'], 110, 6, .22, .5); for (let i = 0; i < 26; i++) wrap(r.next() * N, r.next() * N, 40, g => { const s = r.range(6, 20); g.fillStyle = '#7f92bc'; g.beginPath(); g.ellipse(4, 5, s, s * .6, 0, 0, TAU); g.fill(); g.fillStyle = '#4a566e'; g.beginPath(); g.ellipse(0, 0, s, s * .65, 0, 0, TAU); g.fill(); g.fillStyle = '#eef4ff'; g.beginPath(); g.ellipse(-1, -s * .22, s * .9, s * .38, 0, 0, TAU); g.fill(); }); }),
  () => tileCanvas(1024, (g, N, wrap) => { const r = new RNG(18); slabs(g, N, wrap, r, ['#5a6886', '#64728e', '#50607e', '#6c7a96'], '#8ea2cc', '#a8bade', '#34425e'); strokes(g, wrap, r, N, 260, ['#dbe6fa', '#c2d2ee', '#eef4ff'], 120, 34, .4, .6); })],
  moonsea: [() => tileCanvas(512, (g, N, wrap) => { const r = new RNG(24); g.fillStyle = '#2a2a66'; g.fillRect(0, 0, N, N); strokes(g, wrap, r, N, 200, ['#23235a', '#343478', '#1e1c4c', '#3e3a88'], 160, 30, .3, .5); }), () => null],
};

const GROUND_FS = /* glsl */`
precision highp float; varying vec3 vW; uniform sampler2D tA,tB,uNoise,uShadow,uDisturb; uniform vec3 uKeyCol,uAmbA; uniform float uTime,uDark,uDawn; uniform vec2 uScreen; uniform vec3 uMoonC; uniform vec3 uKeyDir;
#if defined(WATER)||defined(PUDDLE)
uniform sampler2D tRefl; uniform mat4 uReflM; uniform vec3 uMoonD;
#endif
${GL_LIGHT}${GL_FOG}
void main(){
  vec2 p=vW.xz; float sh=0.; { vec2 s=gl_FragCoord.xy/uScreen, e=1.4/uScreen; sh=(texture2D(uShadow,s+e*vec2(1.,.6)).r+texture2D(uShadow,s-e*vec2(1.,.6)).r+texture2D(uShadow,s+e*vec2(-.6,1.)).r+texture2D(uShadow,s-e*vec2(-.6,1.)).r)*.25; }
  vec3 V=normalize(cameraPosition-vW); vec3 L=lmap(p); vec3 col;
  #ifdef WATER
    vec2 n1=texture2D(uNoise,p*.045+uTime*.012).rb-.5, n2=texture2D(uNoise,p*.11-uTime*.017).br-.5; vec4 d=texture2D(uDisturb,(p-uLightXf.xy)*uLightXf.z+.5);
    float wake=sin(d.b*24.-uTime*9.)*smoothstep(.02,.4,d.b)*(1.-smoothstep(.55,1.,d.b)); vec2 n=n1*.55+n2*.35+d.rg*wake*.9;
    vec4 rp=uReflM*vec4(vW.x+n.x*.5,0.,vW.z+n.y*1.1,1.); vec3 rf=texture2D(tRefl,rp.xy/rp.w).rgb; rf=rf/(1.+.9*max(rf.r,max(rf.g,rf.b))); float fr=.17+.83*pow(1.-V.y,2.4); float mk=smoothstep(.40,.58,max(rf.r,rf.g));
    vec3 deep=mix(vec3(.004,.005,.032),vec3(.022,.014,.085),texture2D(uNoise,p*.02).r); deep=mix(deep,vec3(.42,.16,.26),uDawn*.7); { vec3 rv=reflect(-V,normalize(vec3(n.x*.20,1.,n.y*.20))); float ma=acos(clamp(dot(rv,uMoonD),-1.,1.)); col=deep+rf*fr+rf*mk*vec3(.44,.43,.62)+uMoonC*vec3(.62,.66,1.)*(exp(-ma*7.5)*.055+exp(-max(ma-.105,0.)*30.)*.03)*(1.-uDawn); }
    float st=texture2D(uNoise,p*1.13+n*.05).b*texture2D(uNoise,p*.71+3.7).b; col+=vec3(1.2,1.3,2.4)*smoothstep(.56,.64,st)*(.5+.5*sin(uTime*1.7+p.x*3.+p.y*5.))*.8;
    vec2 cw=p*.22+n*.9; float c1=texture2D(uNoise,cw+uTime*.012).g, c2=texture2D(uNoise,cw*1.7-uTime*.016+.4).g; float ca=smoothstep(.30,.02,abs(c1-c2)); ca*=ca; float g=texture2D(uNoise,vec2(p.x*.16+n.x*.7,p.y*.95-uTime*.04)).r; float gl=smoothstep(.62,.66,g+n.x*.3)*smoothstep(.72,.675,g); col+=mix(uMoonC,vec3(.5,.55,1.3),.55)*(gl*.040+ca*.004)*(1.+uDawn); col+=vec3(.55,.6,1.2)*max(wake,0.)*.20;
    col+=L*(.12+.60*gl+.16*ca+.32*max(wake,0.)); col*=1.-sh*.45;
  #else
    float big=texture2D(uNoise,p*.013).r, mid=texture2D(uNoise,p*.051+.3).r; vec3 a=texture2D(tA,p*.105).rgb; vec3 a2=texture2D(tA,p*.047+.37).rgb; a=mix(a,a2,smoothstep(.40,.62,mid)*.55);
    float px=sin(p.y*.055)*3.2+sin(p.y*.021+2.)*2.; float dp=abs(p.x-px)-2.35-(texture2D(uNoise,p*.19).r-.5)*1.5; float pm=1.-smoothstep(-.08,.10,dp);
    vec3 b=texture2D(tB,vec2(p.x-px,p.y)*.14).rgb;
    #ifdef SNOW
      float cov=smoothstep(.43,.60,texture2D(uNoise,p*.075+.11).r+dp*.05); pm*=1.-cov*.92; a*=.93+.16*big;
      float sp=texture2D(uNoise,p*1.7).b*texture2D(uNoise,p*1.13+.5).b; float tw=smoothstep(.47,.56,sp)*(.4+.6*sin(uTime*2.+p.x*9.+p.y*7.));
    #else
      a*=.62+.80*big; float tw=0.;
    #endif
    vec3 base=mix(a,b*(.8+.4*big),pm); float edge=smoothstep(.28,.0,abs(dp-.04));
    #ifndef SNOW
      base*=1.-edge*.38;
    #endif

    // 起伏：由貼圖亮度與雜訊求斜率，月光和燈火才有立體感
    float e1=.055; float h0=dot(base,vec3(.33)); vec2 qx=p+vec2(e1,0.), qz=p+vec2(0.,e1); float hA=dot(texture2D(tA,qx*.105).rgb,vec3(.33)), hB=dot(texture2D(tA,qz*.105).rgb,vec3(.33)); float px1=sin(p.y*.055)*3.2+sin(p.y*.021+2.)*2.; float sA=dot(texture2D(tB,vec2(qx.x-px1,qx.y)*.14).rgb,vec3(.33)), sB=dot(texture2D(tB,vec2(qz.x-px1,qz.y)*.14).rgb,vec3(.33)); float ha=dot(texture2D(tA,p*.105).rgb,vec3(.33)), hb=dot(b,vec3(.33));
    vec2 gr=mix(vec2(hA-ha,hB-ha)*1.5,vec2(sA-hb,sB-hb)*2.6,pm);
    #ifdef SNOW
      float n0=texture2D(uNoise,p*.030).r+texture2D(uNoise,p*.11+.2).r*.22, n1=texture2D(uNoise,(p+vec2(.35,0.))*.030).r+texture2D(uNoise,(p+vec2(.35,0.))*.11+.2).r*.22, n2=texture2D(uNoise,(p+vec2(0.,.35))*.030).r+texture2D(uNoise,(p+vec2(0.,.35))*.11+.2).r*.22; gr=gr*.45+vec2(n1-n0,n2-n0)*2.4*(1.-pm*.7);
    #endif
    vec3 nb=normalize(vec3(-gr.x*3.2,1.,-gr.y*3.2)); float rk=clamp(dot(nb,uKeyDir)/uKeyDir.y,.25,1.85); vec3 g3=lgrad(p); vec2 gd=g3.xz/(length(g3.xz)+.08); float rl=clamp(1.+dot(nb.xz,gd)*1.7,.35,1.9);
    float det=h0; vec3 lit=base*uKeyCol*.86*rk, shd=base*uAmbA*.40*(.75+.25*rk); L*=(1.-sh*.42)*rl;
    #ifdef SNOW
      lit=base*base*uKeyCol*1.02*smoothstep(.35,1.35,rk)*1.2+base*uAmbA*.10; shd=base*base*uAmbA*.26; L*=.60*mix(1./max(rl,.35),1.,.45);
    #endif
    float cl=smoothstep(.40,.56,texture2D(uNoise,p*.010-uTime*.0045).r); float lf=smoothstep(.40,.60,texture2D(uNoise,p*.052+uTime*.0016).r); col=mix(shd,lit,(1.-sh*.92)*(.26+.74*cl*(.45+.55*lf)));
    col+=base*L*(1.0+.8*smoothstep(.12,.5,det)); col+=L*L*.012; col+=vec3(.8,.95,1.4)*max(tw,0.)*1.1*(1.-pm);
    vec3 Hk=normalize(uKeyDir+V); float sp1=pow(max(dot(normalize(vec3(nb.x*1.6,nb.y,nb.z*1.6)),Hk),0.),42.); col+=uKeyCol*sp1*(pm*.16+.03)*(1.-sh)*cl;
    #ifdef PUDDLE
      { float pn=texture2D(uNoise,p*.047+.61).r+(texture2D(uNoise,p*.21).r-.5)*.10-(h0-.12)*.22*pm; float pd=smoothstep(.575,.60,pn)*(.35+.65*pm); if(pd>.01){ vec4 d=texture2D(uDisturb,(p-uLightXf.xy)*uLightXf.z+.5); float wk=sin(d.b*24.-uTime*9.)*smoothstep(.02,.4,d.b)*(1.-smoothstep(.55,1.,d.b)); vec2 rn=(texture2D(uNoise,p*.35+uTime*.03).rb-.5)*.16+d.rg*wk*.5; float rp1=fract(uTime*.6+texture2D(uNoise,floor(p*1.3)*.17).b*7.);
        vec4 rp=uReflM*vec4(vW.x+rn.x,0.,vW.z+rn.y*1.6,1.); vec3 rf=texture2D(tRefl,rp.xy/rp.w).rgb; float fr=.16+.84*pow(1.-V.y,2.4); vec3 wt=col*.34+rf*fr*.95+uFogCol*.18; float gl=pow(max(dot(normalize(vec3(rn.x*1.2,1.,rn.y*1.2)),Hk),0.),220.); wt+=uKeyCol*gl*.8+L*.10+vec3(.5,.6,1.1)*max(wk,0.)*.30; float rimw=smoothstep(.575,.585,pn)*smoothstep(.612,.590,pn); col=mix(col,wt,pd); col+=(uKeyCol*.06+L*.10)*rimw*pd; } }
    #endif
    #ifdef LAVA
      { float ck=texture2D(uNoise,p*.034+.13).a, n0=texture2D(uNoise,p*.021+.4).r, zone=smoothstep(.40,.58,n0)*(1.-pm*.92); float fl=.62+.38*sin(uTime*1.1+n0*30.); float core=smoothstep(.085,.02,ck)*zone, hot=smoothstep(.26,.0,ck)*zone; col=mix(col,vec3(.015,.004,.004),smoothstep(.13,.09,ck)*smoothstep(.06,.09,ck)*zone); col+=vec3(1.05,.16,.02)*hot*hot*fl*.55+vec3(2.3,.46,.05)*core*fl+vec3(1.6,1.0,.3)*smoothstep(.030,.0,ck)*zone*fl; }
    #endif
  #endif
  col*=1.-uDark*.82; gl_FragColor=vec4(fog(col,vW,cameraPosition),1.);
}`;

const FLORA_VS = /* glsl */`
#include <common>
attribute vec4 iO; attribute vec4 aFx; attribute vec3 color; uniform float uTime,uArea,uDens; uniform vec4 uWind,uLightXf; uniform sampler2D uNoise,uDisturb; uniform vec2 uCtr; uniform vec3 uC0,uC1,uC2; varying vec3 vC; varying vec3 vW; varying float vH;
void main(){
  vec2 b=iO.xy*uArea; b+=floor((uCtr-b)/uArea+.5)*uArea; float den=texture2D(uNoise,b*.031).r; float h=smoothstep(uDens,uDens+.14,den+(iO.z-.5)*.10);
  #ifdef PATHCUT
    float px=sin(b.y*.055)*3.2+sin(b.y*.021+2.)*2.; h*=smoothstep(2.2,3.1,abs(b.x-px)+(iO.w-.5)*.6);
  #endif
  float s=h*(.65+.7*iO.w); float a=iO.z*6.283; mat2 r=mat2(cos(a),-sin(a),sin(a),cos(a)); vec3 p=position*vec3(1.,1.,1.)*s; p.xz=r*p.xz; float t=position.y*position.y;
  vec4 d=texture2D(uDisturb,(b-uLightXf.xy)*uLightXf.z+.5); float g=texture2D(uNoise,b*.045-uWind.xy*uTime*.06).r;
  p.xz+=(uWind.xy*(g*1.5-.35)*uWind.z*.55+sin(uTime*2.6+b.x*2.+b.y)*.05)*t*s*BEND; p.xz+=d.rg*t*1.1*s; p.y*=1.-min(length(d.rg),.7)*.7;
  vW=vec3(b.x,0.,b.y)+p; vH=position.y;
  #ifdef VCOL
    vC=color*(.6+.4*iO.w);
  #else
    vC=mix(mix(uC0,uC1,smoothstep(0.,.6,position.y)),uC2,smoothstep(.45,1.,position.y)*(.25+.75*smoothstep(.45,.7,g))); vC*=.75+.5*iO.w;
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
}`;
const FLORA_FS = /* glsl */`precision highp float; varying vec3 vC,vW; varying float vH; uniform vec3 uKeyCol,uAmbA; uniform sampler2D uShadow; uniform vec2 uScreen; uniform float uDark; ${GL_LIGHT}${GL_FOG}
void main(){ float sh=texture2D(uShadow,gl_FragCoord.xy/uScreen).r; vec3 c=vC*mix(uKeyCol*.82,uAmbA*.75,sh*.8*(1.-vH)); c+=vC*lmap(vW.xz)*(.7+1.1*vH); c*=1.-uDark*.82; gl_FragColor=vec4(fog(c,vW,cameraPosition),1.); }`;

// 天候粒子（隨鏡頭環繞的體積）
const WX_VS = /* glsl */`attribute vec4 iO; uniform float uTime; uniform vec3 uC; uniform vec3 uBox; uniform vec4 uWind; uniform float uKind; varying vec2 vQ; varying float vR; varying float vF;
void main(){ float r=iO.w; vec3 v=uKind<.5?vec3(uWind.x*.9,-1.1-r*.7,uWind.y*.9):uKind<1.5?vec3(uWind.x*1.3,-1.7-r*1.6,uWind.y*1.3):uKind<2.5||uKind>4.5?vec3(uWind.x*.7,-.5-r*.5,uWind.y*.7):uKind<3.5?vec3(uWind.x*.12,.10*sin(r*50.),uWind.y*.12):vec3(uWind.x*.5,.9+r*1.4,uWind.y*.5); vec3 p=iO.xyz*uBox+v*uTime; p.x+=sin(uTime*(.8+r)+r*40.)*.6; p.z+=cos(uTime*(.7+r*.8)+r*70.)*.5; vec3 lo=uC-uBox*.5; p=mod(p-lo,uBox)+lo; if(p.y<.02) p.y=.02;
  float a=uTime*(1.+r*2.5)*(r>.5?1.:-1.)+r*50., b=uTime*(.7+r)+r*20.; float s=uKind<.5?.11+.09*r:uKind<1.5?.028+.05*r*r:uKind<2.5?.055+.05*r:uKind<3.5?(.05+.07*r)*(.35+.65*max(0.,sin(uTime*(1.2+r*1.6)+r*90.))):uKind<4.5?.022+.04*r*r:.06+.045*r; vec2 q=position.xy; vec4 cp;
  if(uKind>.5&&uKind<1.5||uKind>2.5&&uKind<4.5){ cp=viewMatrix*vec4(p,1.); cp.xy+=q*s; } else { vec3 o=vec3(q.x*cos(a),q.x*sin(a)*sin(b)+q.y*cos(b),q.x*sin(a)*cos(b)-q.y*sin(b)); cp=viewMatrix*vec4(p+o*s,1.); } vQ=q; vR=r; vF=smoothstep(uBox.y*.5,uBox.y*.35,abs(p.y-uC.y))*smoothstep(1.6,3.4,-cp.z); gl_Position=projectionMatrix*cp; }`;
const WX_FS = /* glsl */`precision highp float; varying vec2 vQ; varying float vR,vF; uniform float uKind; uniform sampler2D tLeaf; uniform vec3 uKeyCol,uW0,uW1; uniform float uDark; void main(){ vec4 c; if(uKind<.5){ float a=texture2D(tLeaf,vQ*.5+.5).a; if(a<.5||vF<.3) discard; vec3 k=vR<.35?vec3(.75,.08,.04):vR<.7?vec3(.95,.27,.05):vec3(.95,.55,.12); c=vec4(k*uKeyCol*.95,1.); } else if(uKind<1.5){ float d=length(vQ); c=vec4(vec3(.85,.93,1.1),smoothstep(1.,.1,d)*.85); } else if(uKind>2.5&&uKind<4.5){ float d=length(vQ); vec3 k=mix(uW0,uW1,step(.6,vR)); c=vec4(k*(1.2+2.2*smoothstep(.45,.0,d)),smoothstep(1.,.0,d)*smoothstep(1.,.35,d)); } else if(uKind>4.5){ float d=length(vQ*vec2(1.35,1.)); if(d>1.||(vQ.y>.55&&abs(vQ.x)<.18)) discard; c=vec4(mix(uW0,uW1,step(.45,vR))*uKeyCol*(1.05+.35*vQ.y),.96); } else { float d=length(vQ*vec2(1.6,1.)+vec2(0.,.0)); if(d>1.) discard; vec3 k=mix(vec3(1.5,.08,.16),vec3(1.0,.8,1.9),step(.62,vR)); c=vec4(k*(.7+.5*vQ.y),.95); } gl_FragColor=vec4(c.rgb*(1.-uDark*.6),c.a*vF); }`;

const MIST_FS = /* glsl */`precision highp float; varying vec3 vW; uniform sampler2D uNoise; uniform float uTime,uI,uDark; uniform vec3 uMist; ${GL_LIGHT}
void main(){ vec2 p=vW.xz; float n=texture2D(uNoise,p*.021+vec2(uTime*.008,uTime*.003)).r*.65+texture2D(uNoise,p*.055-vec2(uTime*.013,-uTime*.006)).r*.45; float d=smoothstep(.44,.80,n); vec2 e=(vW.xz-uLightXf.xy)*uLightXf.z*2.; float f=smoothstep(1.,.55,max(abs(e.x),abs(e.y))); vec3 L=lmap(p); float a=d*uI*f; gl_FragColor=vec4((uMist*.42*a+L*(d*.10+.012)*f)*(1.-uDark*.8),a*.42); }`;
const SHAFT_VS = /* glsl */`attribute vec4 iO; uniform vec2 uCtr; uniform float uTime; varying vec2 v; varying float vA; void main(){ vec2 A=vec2(46.,38.); vec2 b=iO.xy*A; b+=floor((uCtr-b)/A+.5)*A; float w=.8+iO.z*1.6; vec3 p=vec3(b.x,0.,b.y); float h=(position.y*.5+.5)*13.; p+=vec3(-5.5,11.,2.8)/11.*h; p.x+=position.x*w; v=position.xy; vA=(.45+.55*sin(uTime*.3+iO.w*30.))*smoothstep(1.,.5,length((b-uCtr)/A*2.)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
const SKY_FS = /* glsl */`precision highp float; varying vec3 vD; uniform vec3 uS0,uS1,uS2,uMoonC,uMoonDir; uniform sampler2D uNoise; uniform float uTime,uMoonSz,uDawn; float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){ vec3 d=normalize(vD); float h=clamp(d.y,0.,1.); vec3 c=mix(uS2,uS1,smoothstep(.0,.22,h)); c=mix(c,uS0,smoothstep(.12,.75,h)); vec2 q=d.xz/(d.y+.25);
  for(int i=0;i<2;i++){ float f=i==0?26.:58.; vec2 g=q*f+float(i)*7.3, id=floor(g), fp=fract(g)-.5; float r=hs(id); vec2 o=(vec2(hs(id+3.1),hs(id+7.7))-.5)*.7; float s=smoothstep(i==0?.13:.10,0.,length(fp-o))*step(i==0?.80:.62,r); c+=mix(vec3(1.2,1.5,2.4),vec3(2.2,1.6,1.1),hs(id+1.7))*s*(i==0?1.5:.6)*smoothstep(.03,.25,h)*(1.-uDawn)*(.65+.35*sin(uTime*(1.+r*3.)+r*90.)); }
  float cm=dot(d,uMoonDir); float ang=acos(clamp(cm,-1.,1.)); vec3 rt=normalize(cross(uMoonDir,vec3(0.,1.,0.))), up=cross(rt,uMoonDir); vec2 mp=vec2(dot(d,rt),dot(d,up))/uMoonSz; float disc=smoothstep(1.,.985,length(mp))*step(0.,cm); float cr=texture2D(uNoise,mp*.22+.37).r*.75+texture2D(uNoise,mp*.5).r*.35; vec3 mc=uMoonC*(2.3-1.15*smoothstep(.42,.72,cr)); mc*=1.-.25*length(mp);
  float ck=texture2D(uNoise,mp*.16+.62).a; float br=smoothstep(.10,.03,ck)*smoothstep(-.3,.5,mp.x+mp.y*.4); mc=mix(mc,uS1*.6,br*.85);
  c+=uMoonC*(exp(-ang*6.)*.42+exp(-max(ang-uMoonSz,0.)*22.)*.55)*(1.-disc); c=mix(c,mc,disc*(1.-uDawn*.6));
  vec2 cq=d.xz/(d.y+.12); float n=texture2D(uNoise,cq*.055+vec2(uTime*.0022,0.)).r*.6+texture2D(uNoise,cq*.16+vec2(uTime*.004,.2)).r*.4; float cl=smoothstep(.50,.66,n)*smoothstep(.01,.12,h); float ed=smoothstep(.50,.56,n)-smoothstep(.58,.68,n); vec3 cc=mix(uS1*.75,uS2*1.1,smoothstep(.72,.50,n)); cc+=uMoonC*ed*exp(-ang*2.2)*.95; c=mix(c,cc,cl*.86);
  if(uDawn>.01){ vec3 sd=normalize(vec3(-.42,.02+.085*uDawn,-1.)); float sa=acos(clamp(dot(d,sd),-1.,1.)); c+=vec3(1.5,.62,.22)*exp(-sa*4.2)*uDawn*.9+vec3(2.2,1.2,.5)*exp(-max(sa-.075,0.)*20.)*uDawn; c=mix(c,vec3(5.,3.2,1.7),smoothstep(.080,.074,sa)*uDawn); }
  gl_FragColor=vec4(c,1.); }`;

// ───── 建物與植物模型 ─────
const limb = (pts, r0, r1, c, o = {}) => lock(pts, t => lerp(r0, r1, t), t => lerp(r0, r1, t), { c0: c, c1: o.c1 || c, seg: 7, sides: 7, center: [0, 0, 20], ...o });
const box = (p, s, c, o = {}) => solid(new THREE.BoxGeometry(...s), { p, c, ...o }), cylg = (p, r0, r1, h, c, o = {}) => solid(new THREE.CylinderGeometry(r1, r0, h, o.n || 10), { p, c, ...o });
function jizo() { const s = new Sculpt(.04), c = '#8c96a2'; s.cyl([0, .10, 0], .26, .10, { c }); s.ell([0, .42, 0], [.18, .28, .16], { c }); s.ell([0, .80, .01], [.155, .165, .15], { c }); s.ell([0, .60, .05], [.20, .10, .16], { c: '#c8322a' }); s.cap([-.05, .47, .15], [.05, .47, .15], .045, .045, { c }); return s.mesh(.042); }
function bamboo(seed) { const r = new RNG(seed), L = []; for (let i = 0; i < 6; i++) { const x = r.range(-.7, .7), z = r.range(-.6, .6), H = r.range(4.2, 6.4), lx = r.range(-.5, .5), lz = r.range(-.3, .5); L.push(limb([[x, -.05, z], [x + lx * .2, H * .4, z + lz * .2], [x + lx, H, z + lz]], .065, .03, '#3f7a56', { c1: '#7fb870' })); for (let k = 0; k < 4; k++) { const t = .45 + k * .16, px = x + lx * t * t, pz = z + lz * t * t, y = H * t, a = r.next() * TAU; for (let q = 0; q < 3; q++) { const b = a + q * .6; L.push(lock([[px, y, pz], [px + Math.cos(b) * .35, y + .08, pz + Math.sin(b) * .35], [px + Math.cos(b) * .72, y - .20, pz + Math.sin(b) * .72]], t => .055 * Math.sin(PI * Math.min(1, t + .1)), () => .008, { c0: '#4a8a5a', c1: '#a8d080', seg: 3, sides: 4, center: [px, y - 5, pz], ex: .10, ol: .6 })); } } } return mergeGeos(L); }
function swords(seed, n = 3) { const r = new RNG(seed), L = []; for (let i = 0; i < n; i++) { const x = r.range(-.6, .6), z = r.range(-.5, .5), e = [r.range(-.35, .35), r.next() * 3, r.range(-.35, .35)]; const g = mergeGeos([box([0, .45, 0], [.055, 1.0, .015], '#b8c4d8', { mat: 3 }), box([0, .98, 0], [.17, .025, .08], '#8a6a3a'), cylg([0, 1.14, 0], .022, .022, .30, '#3a2a3a', { n: 6 })]); const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...e)).setPosition(x, 0, z); g.applyMatrix4(m); L.push(g); } L.push(solid(new THREE.SphereGeometry(.5, 24, 12), { s: [1.7, .30, 1.35], p: [0, -.04, 0], c: '#9db0da', ol: 0 })); return mergeGeos(L); }
function banner(c1, c2) { return mergeGeos([cylg([0, 1.7, 0], .045, .035, 3.5, '#3a2a30', { n: 6 }), cylg([.38, 3.28, 0], .025, .025, .84, '#3a2a30', { n: 5, e: undefined }), box([.38, 3.3, 0], [.85, .05, .05], '#3a2a30'), surf(6, 12, (u, v) => [.02 + u * .72 * (v > .8 ? 1 - (v - .8) * u * 2.2 : 1), 3.22 - v * 2.3, Math.sin(v * 5 + u * 2) * .06], { c: c1, cuv: (u, v) => { const x = (u - .5) * .72, y = (v - .26) * 2.3, d = Math.hypot(x, y); return (d < .24 && Math.hypot(x - .09, y + .02) > .19) || v > .93 || (v > .55 && v < .58) ? c2 : c1; }, ex: .0 })]); }
function wall(seed) { const r = new RNG(seed), L = []; for (let i = 0; i < 5; i++) { const h = [1.5, 1.7, 1.2, .7, .35][i]; L.push(box([(i - 2) * .82, h / 2, 0], [.84, h, .42], r.next() < .5 ? '#c8d0dc' : '#b4becd'), box([(i - 2) * .82, .22, .02], [.86, .44, .50], '#5a6478')); if (i < 3) L.push(box([(i - 2) * .82, h + .10, 0], [.88, .16, .70], '#3a4258'), box([(i - 2) * .82, h + .22, 0], [.84, .09, .62], '#c4d2ee')); } return mergeGeos(L); }
function crystal(seed, c0, c1, em = .5) { const r = new RNG(seed), L = []; for (let i = 0; i < 6; i++) { const h = r.range(.6, 1.9) * (i ? .75 : 1.2), w = r.range(.12, .26); const g = new THREE.CylinderGeometry(w * .1, w, h, 5, 1).toNonIndexed(); g.computeVertexNormals(); L.push(solid(g, { e: [r.range(-.45, .45), 0, r.range(-.45, .45)], p: [r.range(-.45, .45), h * .42, r.range(-.4, .4)], c: (x, y) => { const a = C(c0), b = C(c1), t = clamp(y / 1.6); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }, em, mat: 3 })); } return mergeGeos(L); }
function floatLantern() { return mergeGeos([box([0, .10, 0], [.62, .10, .62], '#4a3040'), box([0, .42, 0], [.44, .52, .44], '#ffb060', { em: 2.0, ol: .3 }), ...[-1, 1].flatMap(x => [-1, 1].map(z => box([x * .23, .42, z * .23], [.05, .58, .05], '#3a2434'))), box([0, .71, 0], [.54, .05, .54], '#3a2434')]); }
function lilyGeo() { // 彼岸花：以薄片組成，三角形數壓低才能鋪滿整片海
  const pos = [], c = [], ind = [], strip = (pts, w, c0, c1) => { const A = C(c0), B2 = C(c1), n = pts.length, o = pos.length / 3; for (let i = 0; i < n; i++) { const t = i / (n - 1), p = pts[i], q = pts[Math.min(i + 1, n - 1)], pr = pts[Math.max(i - 1, 0)], dx = q[0] - pr[0], dz = q[2] - pr[2], l = Math.hypot(dx, dz) || 1, W = w(t), sx = l < .02 ? 1 : -dz / l, sz = l < .02 ? 0 : dx / l; for (const s of [-1, 1]) { pos.push(p[0] + sx * W * s, p[1], p[2] + sz * W * s); c.push(lerp(A[0], B2[0], t), lerp(A[1], B2[1], t), lerp(A[2], B2[2], t)); } if (i) { const k = o + i * 2; ind.push(k - 2, k - 1, k, k - 1, k + 1, k); } } };
  strip([[0, 0, 0], [.01, .5, 0], [0, 1, 0]], () => .014, '#1c4a3a', '#5a8a4a'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, x = Math.cos(a), z = Math.sin(a), b = a + .5, X = Math.cos(b), Z = Math.sin(b); strip([[0, 1, 0], [x * .15, 1.11, z * .15], [x * .27, 1.07, z * .27], [x * .30, .93, z * .30]], t => .034 * Math.sin(PI * Math.min(1, t * .9 + .1)), '#a00a1e', '#ff3a3a'); strip([[0, 1, 0], [X * .22, 1.18, Z * .22], [X * .38, 1.34, Z * .38]], () => .007, '#d8203a', '#ffd0a0'); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c), 3)); g.setIndex(ind); return g; }
function grassGeo() { const pos = [], ind = [], r = new RNG(2); for (let b = 0; b < 5; b++) { const a = b / 5 * TAU + r.range(-.4, .4), ox = Math.cos(a) * .10, oz = Math.sin(a) * .10, w = .022, dx = Math.cos(a + 1.57) * w, dz = Math.sin(a + 1.57) * w, lx = Math.cos(a) * .15, lz = Math.sin(a) * .15, h = r.range(.75, 1), o = pos.length / 3; pos.push(ox - dx, 0, oz - dz, ox + dx, 0, oz + dz, ox + lx * .35 - dx * .8, h * .55, oz + lz * .35 - dz * .8, ox + lx * .35 + dx * .8, h * .55, oz + lz * .35 + dz * .8, ox + lx, h, oz + lz); ind.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(ind); return g; }

const lava = () => { const r = new RNG(77), L = []; for (let i = 0; i < 5; i++) L.push(solid(new THREE.DodecahedronGeometry(r.range(.28, .5), 0), { p: [r.range(-.6, .6), r.range(.05, .4), r.range(-.5, .5)], e: [r.next() * 3, r.next() * 3, 0], c: (x, y) => (y < .28 ? '#ff6a20' : '#2a1a20'), em: .5 })); return mergeGeos(L); };
const PROPS = {
  bamboo: () => ({
    b1: { g: bamboo(5), fade: 1, n: 34, r: .3 }, b2: { g: bamboo(21), fade: 1, n: 30, r: .3 }, b3: { g: bamboo(44), fade: 1, n: 26, r: .3 }, tree1: { g: tree(9, ['#0c2a24', '#1c5a3c', '#3a8a4c', '#9cc85c'], '#26302c', { h: 4.4 }), fade: 1, leaf: 1, n: 14, r: .38 },
    rock: { g: rock(14, '#4c6462', '#4c8a5c'), n: 28, r: .55 }, jizo: { g: jizo(), n: 26, r: .3 }, hokora: { g: hokora(), n: 8, r: .8, light: [0, .8, '#b0ffb0', 3.6, .7] }, lantern: { g: lantern(0, '#4e6a64'), n: 24, r: .3, light: [0, 0, '#c8ff80', 5.0, .8] }, torii: { g: torii('#b83a28'), fade: 1, n: 6, r: 0 },
  }),
  sakura: () => ({
    tree1: { g: tree(3, ['#7a2a5c', '#d8609c', '#ff9cc8', '#ffe0ee'], '#3a2a38', { h: 4.2, den: 1.1 }), fade: 1, leaf: 1, n: 34, r: .38 }, tree2: { g: tree(18, ['#8a3a74', '#e878b0', '#ffb4d8', '#fff0f6'], '#33242e', { h: 4.9 }), fade: 1, leaf: 1, n: 30, r: .38 }, tree3: { g: tree(27, ['#5c2a6c', '#b85cb0', '#f09cd8', '#ffd8f0'], '#2e2430', { h: 3.7 }), fade: 1, leaf: 1, n: 24, r: .38 },
    rock: { g: rock(24, '#6a6690', '#8a7ca8'), n: 26, r: .55 }, hokora: { g: hokora(), n: 8, r: .8, light: [0, .8, '#ffb0d0', 3.6, .8] }, float: { g: floatLantern(), n: 26, r: .3, light: [0, 0, '#ff9ac0', 4.4, 1.0] }, banner: { g: banner('#c8447c', '#fff0f4'), n: 20, r: .1, dbl: 1 }, lantern: { g: lantern(0, '#625c7c'), n: 24, r: .3, light: [0, 0, '#ffa0b8', 5.0, 1.0] }, torii: { g: torii('#d0386c'), fade: 1, n: 6, r: 0 },
  }),
  inferno: () => ({
    crystal: { g: crystal(35, '#6a0e10', '#ffb050', .9), n: 26, r: .5, light: [0, 0, '#ff5a20', 4.6, 1.0] }, lava: { g: lava(), n: 26, r: .55, light: [0, 0, '#ff6a20', 3.4, .8] }, pillar: { g: torii('#5a2024', 1), n: 20, r: 0 }, dead: { g: tree(41, ['#160a10', '#2a1218', '#4a1c1c', '#8a3018'], '#1a1014', { h: 3.8, den: .30 }), fade: 1, leaf: 1, n: 20, r: .38 }, rock: { g: rock(33, '#3a2a30', '#5a3a3a'), n: 28, r: .55 }, swords: { g: swords(63, 4), n: 24, r: 0 }, banner: { g: banner('#2a1014', '#c83a20'), n: 20, r: .1, dbl: 1 }, lantern: { g: lantern(0, '#4a3438'), n: 24, r: .3, light: [0, 0, '#ff6a28', 5.2, 1.15] }, torii: { g: torii('#8a1a1c'), fade: 1, n: 6, r: 0 },
  }),
  maple: () => ({
    tree1: { g: tree(3, ['#4a0a1e', '#8e1626', '#cc3226', '#f4683a'], '#33242c'), fade: 1, leaf: 1, n: 30, r: .38 }, tree2: { g: tree(8, ['#5a1814', '#a03a1c', '#dc6a28', '#f8a84a'], '#33242c', { h: 3.8 }), fade: 1, leaf: 1, n: 30, r: .38 }, tree3: { g: tree(12, ['#3a0820', '#7e1430', '#c42c40', '#f05a58'], '#2c2028', { h: 4.8 }), fade: 1, leaf: 1, n: 24, r: .38 },
    bamboo: { g: bamboo(5), fade: 1, n: 24, r: .3 }, rock: { g: rock(4, '#5c6878', '#4a6a58'), n: 30, r: .55 }, jizo: { g: jizo(), n: 20, r: .3 }, hokora: { g: hokora(), n: 8, r: .8, light: [0, .8, '#ffb060', 3.6, .8] }, lantern: { g: lantern(), n: 24, r: .3, light: [0, 0, '#ff9a40', 5.0, 1.0] }, torii: { g: torii(), fade: 1, n: 6, r: 0 },
  }),
  snow: () => ({
    pine: { g: pine(2), fade: 1, n: 40, r: .35 }, tree1: { g: tree(6, ['#5a70a8', '#8ca4d8', '#c0d2f4', '#f0f6ff'], '#2e2838', { h: 3.6, den: .8 }), fade: 1, leaf: 1, n: 16, r: .35 }, rock: { g: rock(7, '#5a6884', '#7486a8', 1), n: 30, r: .6 }, swords: { g: swords(3), n: 34, r: 0 }, swords2: { g: swords(9, 5), n: 30, r: 0 }, banner: { g: banner('#a8242c', '#f4ead8'), n: 26, r: .1, dbl: 1 }, banner2: { g: banner('#26366a', '#e8f0ff'), n: 26, r: .1, dbl: 1 }, wall: { g: wall(2), n: 14, r: 1.0 }, ice: { g: crystal(3, '#3a7ad0', '#d8f4ff', .35), n: 22, r: .4, light: [0, 0, '#50a8ff', 3.4, .55] }, lantern: { g: lantern(1, '#5a6684'), n: 24, r: .3, light: [0, 0, '#ffa050', 5.0, .95] }, torii: { g: torii('#a83a3a'), fade: 1, n: 6, r: 0 },
  }),
  moonsea: () => ({
    crystal: { g: crystal(5, '#4a3ad0', '#e8dcff', .7), n: 30, r: .5, light: [0, 0, '#8a6aff', 4.4, .9] }, crystal2: { g: crystal(11, '#7a2ab0', '#ffd0f0', .6), n: 26, r: .5, light: [0, 0, '#d060e0', 4.0, .7] }, pillar: { g: pillar(4), n: 24, r: .5 }, pillar2: { g: pillar(9), n: 24, r: .5 }, broken: { g: torii('#b02a44', 1), n: 16, r: 0 }, torii: { g: torii('#c83048'), fade: 1, n: 6, r: 0 }, rock: { g: rock(9, '#3a3a6e', '#6a68b0'), n: 24, r: .55 }, float: { g: floatLantern(), n: 30, r: 0, float: 1, light: [0, 0, '#ff9a50', 4.2, .95] },
  }),
};

export const pathX = z => Math.sin(z * .055) * 3.2 + Math.sin(z * .021 + 2) * 2;
const CELL = 6.4, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();

export class World {
  constructor(si) {
    const S = this.S = STAGES[si]; this.si = si; this.root = new THREE.Group(); R.scene.add(this.root); this.dawn = 0; this.time = 0; this.colliders = []; this.lights = []; this.cx = 1e9;
    this.u = { uTime: U.uTime, uDawn: { value: 0 }, uMoonC: { value: col(S.moon) } };
    const [ta, tb] = GROUND[S.id].map(f => f(1024)); this.tex = [ta, tb].filter(Boolean);
    const gm = new THREE.ShaderMaterial({ vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: GROUND_FS, uniforms: { ...shared(['uNoise', 'uShadow', 'uDisturb', 'uKeyCol', 'uAmbA', 'uTime', 'uDark', 'uScreen', 'uLightMap', 'uLightXf', 'uFogCol', 'uFogP', 'uKeyDir']), tA: { value: ta }, tB: { value: tb }, uMoonD: { value: this.moonD = new THREE.Vector3(0, 1, 0) }, ...this.u, ...reflU }, defines: S.water ? { WATER: 1 } : S.id === 'snow' ? { SNOW: 1 } : S.lava ? { LAVA: 1 } : { PUDDLE: 1 } });
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260).rotateX(-PI / 2), gm); this.ground.frustumCulled = false; this.ground.renderOrder = -5; this.root.add(this.ground); R.reflectOn = !!S.water || S.id === 'maple' || !!S.puddle;
    // 植被
    this.flora = []; const q = R.q.grass; if (S.grass) this.addFlora(grassGeo(), Math.round((S.id === 'snow' ? 5200 : 15000) * q), 46, S.id === 'snow' ? .53 : .40, { bend: 1, cols: S.grass, h: S.id === 'snow' ? .5 : .46, cut: 1 });
    if (S.id === 'maple') this.addFlora(lilyGeo(), Math.round(900 * q), 46, .60, { bend: .6, vcol: 1, h: .62, cut: 1 }); if (S.id === 'inferno') this.addFlora(lilyGeo(), Math.round(2600 * q), 46, .50, { bend: .6, vcol: 1, h: .66, cut: 1 }); if (S.id === 'moonsea') this.addFlora(lilyGeo(), Math.round(3600 * q), 46, .49, { bend: .6, vcol: 1, h: .72 });
    if (!U.uLeafT.value) U.uLeafT.value = leafTex(mapleLeaf);
    // 建物
    this.P = {}; const defs = PROPS[S.props](); for (const k in defs) { const d = defs[k], set = toonSet({ fade: d.fade, leaf: d.leaf, double: d.dbl || d.leaf, outline: 1.35, prop: 1 }); const m = toonMesh(d.g, set, { count: d.n, outline: R.q.outline }); m.main.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(m); this.P[k] = { ...d, m, k: 0 }; }
    // 天候
    const wk = { leaf: 0, snow: 1, petal: 2, firefly: 3, ember: 4, sakura: 5 }[S.weather], wn = Math.round([240, 700, 260, 150, 420, 460][wk] * R.q.parts), wg = this.quad(wn, 31); const lc = document.createElement('canvas'); lc.width = lc.height = 64; const lg = lc.getContext('2d'); lg.translate(32, 32); lg.fillStyle = '#fff'; mapleLeaf(lg, 29); lg.fill();
    this.wxU = { uC: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(34, 13, 28) }, uKind: { value: wk }, uW0: { value: col(S.wx?.[0] || '#fff') }, uW1: { value: col(S.wx?.[1] || '#fff') }, tLeaf: { value: new THREE.CanvasTexture(lc) } }; const wm = new THREE.Mesh(wg, new THREE.ShaderMaterial({ vertexShader: WX_VS, fragmentShader: WX_FS, uniforms: { ...shared(['uTime', 'uWind', 'uKeyCol', 'uDark']), ...this.wxU }, transparent: true, depthWrite: false, side: THREE.DoubleSide })); wm.frustumCulled = false; wm.renderOrder = 30; this.root.add(wm); this.wx = wm;
    // 霧與月光束
    this.mistU = { uMist: { value: col(S.mist) }, uI: { value: S.mistI } }; this.mist = [.35, 1.1].map((y, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-PI / 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz+vec3(' + (i * 17.3) + ',0.,' + (i * 9.1) + ')*0.; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: MIST_FS, uniforms: { ...shared(['uNoise', 'uTime', 'uDark', 'uLightMap', 'uLightXf']), ...this.mistU }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.position.y = y; m.frustumCulled = false; m.renderOrder = 6 + i; this.root.add(m); return m; });
    this.shU = { uCtr: { value: new THREE.Vector2() }, uCol: { value: col(S.shaft) } }; const sm = new THREE.Mesh(this.quad(14, 77), new THREE.ShaderMaterial({ vertexShader: SHAFT_VS, fragmentShader: 'precision highp float; varying vec2 v; varying float vA; uniform vec3 uCol; uniform float uDark; void main(){ float a=smoothstep(1.,.0,abs(v.x))*smoothstep(1.,.3,v.y)*smoothstep(-1.,-.6,v.y); gl_FragColor=vec4(uCol*a*vA*.085*(1.-uDark),0.); }', uniforms: { ...shared(['uTime', 'uDark']), ...this.shU }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide })); sm.frustumCulled = false; sm.renderOrder = 28; this.root.add(sm); this.shaft = sm;
    // 天空與遠山
    this.skyU = { uS0: { value: col(S.sky[0]) }, uS1: { value: col(S.sky[1]) }, uS2: { value: col(S.sky[2]) }, uMoonC: { value: col(S.moon) }, uMoonDir: { value: new THREE.Vector3(.12, .26, -1).normalize() }, uMoonSz: { value: .17 }, uDawn: this.u.uDawn };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), new THREE.ShaderMaterial({ vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: SKY_FS, uniforms: { ...shared(['uNoise', 'uTime']), ...this.skyU }, side: THREE.BackSide, depthWrite: false })); this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.sky.layers.enable(2); this.root.add(this.sky);
    this.hillC = [0, 1, 2].map(() => ({ value: new THREE.Color() })); this.hills = [0, 1, 2].map(k => { const N = 160, pos = [], ind = [], rad = 150 - k * 30; for (let i = 0; i <= N; i++) { const a = i / N * TAU, h = (k === 0 ? 20 : k === 1 ? 11 : 6) * (.55 + .5 * Math.sin(a * 5 + k * 2) * Math.sin(a * 3 + k) + .22 * Math.sin(a * 17 + k * 5) + (k === 2 ? .20 * Math.abs(Math.sin(a * 61)) : .08 * Math.sin(a * 43))); pos.push(Math.cos(a) * rad, -3, Math.sin(a) * rad, Math.cos(a) * rad, Math.max(h, 1), Math.sin(a) * rad); if (i < N) { const o = i * 2; ind.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(ind); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: 'varying float h; void main(){ h=position.y; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }', fragmentShader: 'precision highp float; varying float h; uniform vec3 c; uniform vec3 f; void main(){ gl_FragColor=vec4(mix(f,c,smoothstep(-1.,9.,h)),1.); }', uniforms: { c: this.hillC[k], f: { value: new THREE.Color() } }, side: THREE.DoubleSide })); m.frustumCulled = false; m.renderOrder = -9; m.layers.enable(2); this.root.add(m); return m; });
    this.setDawn(0); this.setCine(false);
  }
  setCine(v) { this.cine = v; if (this.S.water) { v ? this.skyU.uMoonDir.value.set(.12, .26, -1).normalize() : this.skyU.uMoonDir.value.set(-.20, 1.06, -1).normalize(); this.skyU.uMoonSz.value = v ? .17 : .105; this.moonD.copy(this.skyU.uMoonDir.value); } if (v) this.sky.layers.enable(0); else this.sky.layers.disable(0); this.sky.visible = v || !!this.S.water; for (const h of this.hills) h.visible = v; U.uFogP.value.set(v ? 14 : 24, v ? 95 : 44, v ? .96 : .9, .08); }
  quad(n, seed) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const r = new RNG(seed), a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = r.next(); g.setAttribute('iO', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; return g; }
  addFlora(geo, n, area, dens, o) {
    const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.setAttribute('position', geo.attributes.position); if (geo.attributes.color) g.setAttribute('color', geo.attributes.color); const a = new Float32Array(n * 4), r = new RNG(55 + n); for (let i = 0; i < a.length; i++) a[i] = r.next(); g.setAttribute('iO', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    const cs = o.cols || ['#000', '#000', '#000'], u = { ...shared(['uTime', 'uWind', 'uLightXf', 'uNoise', 'uDisturb', 'uKeyCol', 'uAmbA', 'uShadow', 'uScreen', 'uDark', 'uLightMap', 'uFogCol', 'uFogP']), uArea: { value: area }, uDens: { value: dens }, uCtr: { value: new THREE.Vector2() }, uC0: { value: col(cs[0]) }, uC1: { value: col(cs[1]) }, uC2: { value: col(cs[2]) } }; const def = { BEND: o.bend.toFixed(2) }; if (o.cut) def.PATHCUT = 1; if (o.vcol) def.VCOL = 1;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: FLORA_VS, fragmentShader: FLORA_FS, uniforms: u, defines: def, side: THREE.DoubleSide })); m.frustumCulled = false; m.scale.setScalar(1); g.setAttribute('position', new THREE.BufferAttribute(geo.attributes.position.array.map((v, i) => v), 3)); m.onBeforeRender = () => { }; m.material.vertexShader = m.material.vertexShader.replace('*s; p.xz=r*p.xz;', `*s*${(o.h).toFixed(3)}; p.xz=r*p.xz;`); if (this.S.water) m.layers.enable(2); this.root.add(m); this.flora.push(m);
  }
  setDawn(k) {
    this.dawn = k; const S = this.S, D = S.dawn, mixc = (a, b, m = 1) => col(a).lerp(col(b), k).multiplyScalar(m); this.u.uDawn.value = k;
    U.uKeyCol.value.copy(mixc(S.key, D.key, S.keyI * (1 + k * .15))); U.uAmbA.value.copy(mixc(S.ambA, D.ambA, 1.5)); U.uAmbB.value.copy(mixc(S.ambB, D.ambB, 1.5)); U.uRimCol.value.copy(mixc(S.rim, D.rim, S.rimI)); U.uFogCol.value.copy(mixc(S.fog, D.fog)); this.mistU.uMist.value.copy(mixc(S.mist, D.mist)); R.mistCol.copy(this.mistU.uMist.value); R.fx.mist = (S.mistV ?? 1) * (1 + k * .5); this.mistU.uI.value = S.mistI * (1 + k * .4);
    for (let i = 0; i < 3; i++) { this.skyU['uS' + i].value.copy(mixc(S.sky[i], D.sky[i])); this.hillC[i].value.copy(mixc(S.sky[1], D.sky[1])).lerp(U.uFogCol.value, .25 + .1 * i).multiplyScalar([.62, .36, .16][i]); this.hills[i].material.uniforms.f.value.copy(mixc(S.sky[2], D.sky[2])).lerp(U.uFogCol.value, .5).multiplyScalar(.7); }
    const g = S.grade; R.fx.shadowTint.setRGB(lerp(g[0][0], 1.02, k), lerp(g[0][1], .97, k), lerp(g[0][2], 1.02, k)); R.fx.hiTint.setRGB(lerp(g[1][0], 1.06, k), g[1][1], lerp(g[1][2], .92, k));
  }
  place(kind, x, z, s, a, tilt = 0) { const d = this.P[kind]; if (!d || d.k >= d.n) return; _q.setFromEuler(_e.set(tilt, a, tilt * .6)); _m.compose(_p.set(x, 0, z), _q, _s.set(s, s, s)); d.m.main.setMatrixAt(d.k++, _m); if (d.r) this.colliders.push(x, z, d.r * s); if (d.light) { const ca = Math.cos(a), sa = Math.sin(a), lz = d.light[1]; this.lights.push([x + sa * lz, z + ca * lz, col(d.light[2]), d.light[3], d.light[4], hash2(x * 10, z * 10) * 9]); } }
  clearing(x, z, r) { this.clr = [x, z, r]; if (this.cx < 1e8) this.rebuild(this.cx, this.cz); }
  rebuild(cx, cz) {
    this.colliders.length = 0; this.lights.length = 0; for (const k in this.P) this.P[k].k = 0; const id = this.S.id;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
      const gx = cx + i, gz = cz + j, h = hash2(gx, gz, 3), x = (gx + .2 + .6 * hash2(gx, gz, 5)) * CELL, z = (gz + .2 + .6 * hash2(gx, gz, 7)) * CELL, a = hash2(gx, gz, 11) * TAU, s = .85 + .35 * hash2(gx, gz, 13), px = pathX(z), dp = Math.abs(x - px); if (Math.hypot(x, z) < 4) continue; if (this.clr && Math.hypot(x - this.clr[0], z - this.clr[1]) < this.clr[2]) continue;
      if (id !== 'moonsea' && dp < 3.6) continue;
      if (id === 'maple') { h < .08 ? this.place('tree1', x, z, s, a) : h < .15 ? this.place('tree2', x, z, s, a) : h < .20 ? this.place('tree3', x, z, s, a) : h < .27 ? this.place('bamboo', x, z, s, a) : h < .48 ? this.place('rock', x, z, s, a) : h < .56 ? this.place('jizo', x, z, s, (x > px ? -1 : 1) * 1.2) : h < .59 && this.place('hokora', x, z, 1, (x > px ? -1 : 1) * .9); }
      if (id === 'bamboo') { h < .15 ? this.place('b1', x, z, s, a) : h < .29 ? this.place('b2', x, z, s, a) : h < .41 ? this.place('b3', x, z, s * .92, a) : h < .47 ? this.place('tree1', x, z, s, a) : h < .60 ? this.place('rock', x, z, s, a) : h < .71 ? this.place('jizo', x, z, s, (x > px ? -1 : 1) * 1.2) : h < .74 && this.place('hokora', x, z, 1, (x > px ? -1 : 1) * .9); }
      if (id === 'sakura') { h < .07 ? this.place('tree1', x, z, s * .86, a) : h < .14 ? this.place('tree2', x, z, s * .86, a) : h < .20 ? this.place('tree3', x, z, s * .86, a) : h < .32 ? this.place('rock', x, z, s, a) : h < .52 ? this.place('float', x, z, s, a) : h < .58 ? this.place('banner', x, z, s, (a - PI) * .15, .06) : h < .61 && this.place('hokora', x, z, 1, (x > px ? -1 : 1) * .9); }
      if (id === 'inferno') { h < .10 ? this.place('crystal', x, z, s, a) : h < .20 ? this.place('lava', x, z, s, a) : h < .25 ? this.place('pillar', x, z, .9, a) : h < .33 ? this.place('dead', x, z, s, a) : h < .45 ? this.place('rock', x, z, s, a) : h < .54 ? this.place('swords', x, z, s, a) : h < .61 && this.place('banner', x, z, s, (a - PI) * .15, -.06); }
      if (id === 'snow') { h < .10 ? this.place('pine', x, z, s * .74, a) : h < .13 ? this.place('tree1', x, z, s, a) : h < .33 ? this.place('swords', x, z, s, a) : h < .45 ? this.place('swords2', x, z, s, a) : h < .53 ? this.place('banner', x, z, s, (a - PI) * .15, .06) : h < .61 ? this.place('banner2', x, z, s, (a - PI) * .15, -.06) : h < .68 ? this.place('wall', x, z, 1, a) : h < .76 ? this.place('ice', x, z, s, a) : h < .85 && this.place('rock', x, z, s, a); }
      if (id === 'moonsea') { h < .10 ? this.place('crystal', x, z, s, a) : h < .17 ? this.place('crystal2', x, z, s, a) : h < .24 ? this.place('pillar', x, z, s, a) : h < .31 ? this.place('pillar2', x, z, s, a, .12) : h < .35 ? this.place('broken', x, z, .9, a) : h < .43 ? this.place('rock', x, z, s, a) : h < .60 && this.place('float', x, z, s, a); }
    }
    const z0 = cz * CELL; if (id !== 'moonsea') { for (let k = -4; k <= 4; k++) { const n = Math.round(z0 / 9) + k, z = n * 9 + 2, px = pathX(z); for (const s of [-1, 1]) if (hash2(n, s, 9) < .8 && !(this.clr && Math.hypot(px + s * 3.15 - this.clr[0], z - this.clr[1]) < this.clr[2])) this.place('lantern', px + s * 3.15, z + s * .8, 1, s > 0 ? -PI / 2 : PI / 2); } }
    for (let k = -1; k <= 1; k++) { const n = Math.round(z0 / 34) + k, z = n * 34 - 12, x = id === 'moonsea' ? Math.sin(n * 2.4) * 10 : pathX(z); this.place('torii', x, z, 1.12, id === 'moonsea' ? Math.sin(n) * .5 : -Math.cos(z * .055) * .18); }
    for (const k in this.P) { const d = this.P[k]; for (const m of d.m.parts) m.count = d.k; d.m.main.instanceMatrix.needsUpdate = true; d.m.visible = d.k > 0; }
  }
  update(dt, x, z) {
    this.time += dt; const gx = Math.round(x / CELL - .5), gz = Math.round(z / CELL - .5); if (gx !== this.cx || gz !== this.cz) { this.cx = gx; this.cz = gz; this.rebuild(gx, gz); }
    this.ground.position.set(x, 0, z); this.sky.position.set(R.camera.position.x, 0, R.camera.position.z); for (const h of this.hills) h.position.set(x, 0, z); for (const f of this.flora) f.material.uniforms.uCtr.value.set(x, z - 1.5); for (const m of this.mist) m.position.set(x, m.position.y, z); this.shU.uCtr.value.set(x, z); this.wxU.uC.value.set(x, 5.5, z + 1); { const v = R.volReady(); this.shaft.visible = this.dawn < .9 && !v; this.mist[0].visible = !v; this.mist[1].visible = !v && !this.cine; }
    const t = this.time; for (const l of this.lights) addLight(l[0], l[1], l[2], l[3], l[4] * (1 + .10 * Math.sin(t * 8 + l[5] * 7) + .07 * Math.sin(t * 17.3 + l[5] * 13)) * (1 - this.dawn * .6));
  }
  collide(p, r = .3) { const c = this.colliders; for (let i = 0; i < c.length; i += 3) { const dx = p.x - c[i], dz = p.z - c[i + 1], R1 = c[i + 2] + r, d2 = dx * dx + dz * dz; if (d2 < R1 * R1 && d2 > 1e-6) { const d = Math.sqrt(d2), k = (R1 - d) / d; p.x += dx * k; p.z += dz * k; } } }
  dispose() { R.scene.remove(this.root); this.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); this.tex.forEach(t => t.dispose()); this.wxU.tLeaf.value.dispose(); }
}
