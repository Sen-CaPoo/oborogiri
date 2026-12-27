// 髮型：髮束從髮旋沿著頭型流下，分層堆疊；馬尾與長髮交給彈簧節點
import * as THREE from 'three';
import { Sculpt, solid, lock, C } from './sdf.js';
import { TAU, PI, smooth, RNG, lerp, clamp } from './util.js';

const D = PI / 180, V = (x, y, z) => new THREE.Vector3(x, y, z);

export function buildHair(sp, chin, HS, HEAD) {
  const out = [], ropes = [], c = sp.hair, S = HS, cc = [0, .565, -.035], rr = [.405, .43, .45], rng = new RNG(sp.f * 31 + sp.hairStyle.length * 7 + 3); let id = 1;
  const W = (x, y, z) => [x * S, chin + y * S, z * S], cen = W(...cc), J = a => rng.range(-a, a);
  const dir = (az, el) => V(Math.cos(el * D) * Math.sin(az * D), Math.sin(el * D), Math.cos(el * D) * Math.cos(az * D));
  const at = (d, off = 0) => W(cc[0] + rr[0] * (1 + off) * d.x, cc[1] + rr[1] * (1 + off) * d.y, cc[2] + rr[2] * (1 + off) * d.z), sk = (az, el, off) => at(dir(az, el), off);
  const slerp = (a, b, t) => { const o = Math.acos(clamp(a.dot(b), -1, 1)); if (o < 1e-3) return a.clone(); const s = Math.sin(o); return a.clone().multiplyScalar(Math.sin((1 - t) * o) / s).addScaledVector(b, Math.sin(t * o) / s); };
  // 髮束輪廓：根部中等寬、中段最寬、末端收尖
  const prof = (w, p = .8, r = .30) => t => w * S * Math.max(t < .4 ? lerp(r, 1, smooth(0, .4, t)) : 1, 0) * Math.pow(Math.max(0, 1 - Math.pow(t, 2.6 / p)), p * .9) + .0003;
  const add = (pts, w, o = {}) => {
    const g = lock(pts, prof(w, o.p ?? .8, o.r), prof(w * (o.th ?? .34), o.p ?? .8, o.r), { c0: c[o.base ?? 0], c1: o.tip ?? c[1], gp: o.gp || (t => Math.pow(t, 1.6)), seg: o.seg ?? 11, sides: 8, center: o.cen || cen, mat: 2, bone: HEAD, sphere: o.sphere ?? .62, twist: o.twist || 0, ol: o.ol ?? 1, id: id++ });
    const F = g.attributes.aFx.array; for (let i = 0; i < F.length; i += 4) { const t = F[i + 3]; F[i + 2] = (o.ol ?? .9) * smooth(.28, .62, t); } out.push(g); return g;
  };
  // 從 a 方向流到 b 方向，off 為離頭皮高度（根、中、尾），drop 之後可接自由垂下的點
  const flow = (a, b, off, w, o = {}) => { const p = [], n = o.n ?? 5; for (let i = 0; i < n; i++) { const t = i / (n - 1), k = t < .5 ? lerp(off[0], off[1], smooth(0, .5, t)) : lerp(off[1], off[2], smooth(.5, 1, t)); const d = slerp(a, b, lerp(o.t0 ?? .06, 1, t)); if (o.sw) { const q = Math.sin(t * PI * .5); d.applyAxisAngle(V(0, 1, 0), o.sw * D * q * q); } p.push(at(d, k)); } if (o.tail) for (const q of o.tail) p.push(q); return add(p, w, o); };

  // 髮底：只露出縫隙的深色
  const cap = new Sculpt(.02); cap.ell(cen, rr.map(r => r * S * 1.03), { c: sp.hairDark || c[0], bone: HEAD, mat: 2, ol: .3 }); cap.box(W(0, .28, .40), [.35 * S, .34 * S, .34 * S], .06, { sub: 1, k: .03 }); cap.box(W(0, -.14, .1), [.6 * S, .27 * S, .6 * S], .02, { sub: 1, k: .03 }); out.push(cap.mesh(.0125));
  const st = sp.hairStyle, WH = dir(180, 66);

  // 瀏海：list = [方位, 收尾仰角, 寬]；part 決定分線位置
  const bangs = (list, o = {}) => list.forEach(([az, el, w, ex = {}], i) => { const root = dir((o.part ?? 0) + az * .22, o.rootEl ?? 80); flow(root, dir(az, el), [.02, .125 + (i % 2) * .02, ex.lift ?? .085], w, { p: ex.p ?? o.p ?? .7, sw: ex.sw ?? o.sw ?? 0, tip: ex.tip, r: .42, th: .30, twist: J(.10) + (ex.tw || 0), n: 6 }); });
  const side = (s, o) => { for (let k = 0; k < (o.n ?? 3); k++) { const z = .20 - k * .115; add([sk(s * (40 + k * 24), 52, .035), sk(s * (66 + k * 16), 24, .115), W(s * (.415 + k * .014), .40, z), W(s * (.40 + (o.fl || 0) * .5), lerp(.40, o.len, .55), z + .01), W(s * (.355 + (o.fl || 0) + k * .015), o.len + k * (o.st ?? .05) + J(.015), z + .03)], o.w * (1 - k * .10), { tip: o.tip ?? c[1], p: o.p ?? .62, r: .5, th: .34 }); } };
  // 後腦層：n 束，從髮旋往外，收在 el
  const back = (n, el, off, w, o = {}) => { const a0 = o.a0 ?? 78; for (let i = 0; i < n; i++) { const a = a0 + (i + (o.half ? .5 : 0)) / (n - (o.half ? 0 : 1)) * (360 - 2 * a0); if (a > 360 - a0 + 1) continue; const d = dir(a, el + J(o.je ?? 3)); flow(WH, d, off, w * (1 + J(.1)), { p: o.p ?? .66, sw: o.sw, tip: o.tip, th: o.th ?? .32, r: o.r ?? .35, tail: o.tail && o.tail(a, d), base: o.base, n: 5 }); } };
  // 頭頂蓋面：往兩側與前方鋪開，遮住髮底
  const crown = (n, el, off, w, o = {}) => { for (let i = 0; i < n; i++) { const a = -(o.span ?? 100) + i * (2 * (o.span ?? 100)) / (n - 1); flow(WH, dir(a, el), off, w, { p: .6, r: .4, th: .26, ol: .55, ...o }); } };
  const rope = (p, o) => ropes.push({ pts: p, bone: HEAD, sides: 8, id: id++, c0: c[0], c1: c[2], ...o });

  if (st === 'pony') {
    crown(11, 34, [.02, .07, .055], .165);
    bangs([[-64, -16, .13], [-50, -4, .15], [-35, 3, .15], [-20, 0, .15, { sw: 5 }], [-5, -9, .145, { sw: 7 }], [12, 1, .15, { sw: 8 }], [29, 4, .15], [46, -3, .15], [62, -15, .13]], { part: 14 });
    side(1, { len: -.16, w: .125, tip: c[2], fl: .02 }); side(-1, { len: -.16, w: .125, tip: c[2], fl: .02 });
    // 往馬尾根部收攏的後髮
    const tie = dir(180, 50); for (let i = 0; i < 19; i++) { const a = 68 + i / 18 * 224, d = dir(a, -40 + Math.abs(180 - a) * .22), e = slerp(d, tie, .97); add([0, .25, .5, .75, 1].map((t, k) => at(slerp(d, e, t), [.0, .045, .06, .07, .10][k])), .118, { p: .5, th: .26, r: .55, sphere: .8, ol: .5 }); }
    const base = sk(180, 50, .12); for (let i = 0; i < 12; i++) { const a = (i / 11) * TAU, r = i === 11 ? 0 : 1, ox = Math.cos(a) * .115 * r * S, oz = Math.sin(a) * .07 * r * S, L = 2.55 + J(.45) - r * .2, p = []; for (let k = 0; k < 8; k++) { const t = k / 7; p.push([base[0] + ox * (1 + t * 2.7), base[1] + (.20 * Math.sin(t * 2.7) - L * .92 * Math.pow(t, 1.42)) * S, base[2] - (.09 + .56 * Math.sin(t * 1.85)) * S + oz * (1 + t)]); } rope(p, { gp: t => smooth(.38, 1, t), w: prof(.135 - r * .012, .6, .5), th: prof(.066, .6, .5), ref: [Math.cos(a) * .7, .1, -1], stiff: 32, k0: 6.5, grav: 5, wind: .95, seg: 19 }); }
    out.push(solid(new THREE.TorusGeometry(.105 * S, .05 * S, 10, 18), { p: sk(180, 48, .11), e: [-.78, 0, 0], c: sp.bow, bone: HEAD }));
    // 緞帶結
    for (const s of [-1, 1]) { const b = sk(180, 45, .16); for (const [q, w, up] of [[1, .15, .10], [.72, .11, -.02]]) out.push(lock([b, [b[0] + s * .15 * q * S, b[1] + (.10 + up) * S, b[2] - .05 * S], [b[0] + s * .34 * q * S, b[1] + (.08 + up) * S, b[2] - .06 * S], [b[0] + s * .42 * q * S, b[1] + (-.07 + up) * S, b[2] - .05 * S], [b[0] + s * .22 * q * S, b[1] - .05 * S, b[2] - .03 * S], b], t => S * (.024 + w * Math.sin(PI * t) * .72), () => S * .016, { c: sp.bow, c1: '#8a1018', gp: t => 1 - Math.sin(PI * t), seg: 16, sides: 6, center: [b[0], b[1], b[2] + .3], bone: HEAD })); ropes.push({ pts: [0, 1, 2, 3, 4, 5].map(k => [b[0] + s * (.05 + k * .05) * S, b[1] - k * .24 * S, b[2] - (.05 + k * .03) * S]), bone: HEAD, c0: sp.bow, c1: '#ff7a3a', gp: t => t * t, w: t => S * (.045 + .06 * t), th: () => S * .010, ref: [0, 0, -1], mat: 0, stiff: 26, k0: 6, grav: 4, wind: 1.25, sides: 4, seg: 13 }); }
    out.push(solid(new THREE.SphereGeometry(.055 * S, 10, 8), { p: sk(180, 45, .20), c: '#f0c25a', mat: 3, bone: HEAD }));
    add([sk(8, 84, .04), sk(24, 80, .24), sk(48, 66, .36), sk(66, 48, .33)], .055, { p: .7, th: .5 }); // 呆毛
  }
  if (st === 'wolf') {
    crown(11, 30, [.02, .12, .13], .17);
    bangs([[-66, -14, .14], [-52, -4, .155], [-38, -10, .15], [-24, 2, .155], [-10, -12, .15], [6, -1, .155], [22, -8, .155], [38, 3, .155], [54, -5, .15], [68, -16, .13]], { part: -16, sw: 7, p: .62 });
    side(1, { len: .10, w: .13, fl: .07, n: 3, st: .03 }); side(-1, { len: .10, w: .13, fl: .07, n: 3, st: .03 });
    for (let r = 0; r < 4; r++) back(12 - r, 18 - r * 16, [.03, .13 - r * .01, .34 - r * .05], .165 - r * .006, { half: r % 2, p: .8, tip: c[1 + (r % 2)], sw: 9, je: 8, a0: 70 });
    for (let i = 0; i < 9; i++) flow(WH, dir(-120 + i * 30, 40 + (i % 2) * 16 + J(5)), [.06, .20, .44 + J(.06)], .125, { p: .9, tip: c[1], sw: 16, th: .42 }); // 翹起的短束
    for (let i = 0; i < 5; i++) { const p = []; for (let k = 0; k < 7; k++) p.push([(i - 2) * .055 * S * (1 + k * .35), chin + (.24 - k * .27) * S, (-.45 - .07 * Math.sin(k * .6)) * S]); rope(p, { gp: t => t, w: prof(.085, .6, .6), th: prof(.045, .6, .6), ref: [(i - 2) * .4, 0, -1], stiff: 38, k0: 7, seg: 14 }); }
  }
  if (st === 'twin') {
    crown(9, 46, [.02, .07, .05], .165, { span: 62 });
    bangs([[-60, -12, .125], [-47, 1, .14], [-33, 4, .14], [-19, 1, .14], [-5, 5, .14], [10, -2, .145, { sw: 7 }], [26, 3, .14, { sw: 5 }], [42, 3, .14], [57, -10, .125]], { part: -10, p: .5 });
    side(1, { len: -.10, w: .11, tip: c[2] }); side(-1, { len: -.10, w: .11, tip: c[2] });
    for (const s of [-1, 1]) {
      const tie = dir(s * 112, 28); for (let i = 0; i < 12; i++) { const t = i / 11, d = i < 7 ? dir(s * lerp(180, 74, i / 6), lerp(-30, -14, i / 6)) : dir(s * lerp(8, 172, (i - 7) / 4), 86 - Math.abs((i - 7) / 4 - .4) * 44); add([0, .28, .52, .78, .98].map((q, k) => at(slerp(d, tie, q), [.012, .05, .062, .07, .10][k])), .125, { p: .5, th: .25, r: .6, sphere: .8, ol: .5 }); }
      const b = sk(s * 112, 28, .15); out.push(solid(new THREE.TorusGeometry(.085 * S, .042 * S, 10, 16), { p: b, e: [0, s * .5, .9 * s], c: '#f0c040', mat: 3, bone: HEAD })); out.push(solid(new THREE.SphereGeometry(.062 * S, 12, 10), { p: [b[0] + s * .03 * S, b[1] - .13 * S, b[2] + .07 * S], c: '#ffd968', mat: 3, em: .15, bone: HEAD }));
      for (let i = 0; i < 9; i++) { const a = i / 8 * TAU, r = i < 8 ? .075 : 0, p = [], L = 1.95 + J(.35); for (let k = 0; k < 8; k++) { const t = k / 7; p.push([b[0] + s * (.05 + .50 * Math.sin(t * 2.0)) * S + Math.cos(a) * r * S * (1 + t * 1.2), b[1] + (.16 * Math.sin(t * 3) - L * Math.pow(t, 1.35)) * S, b[2] - (.14 * t) * S + Math.sin(a) * r * S * (1 + t * 1.2)]); } rope(p, { gp: t => smooth(.30, 1, t), w: prof(.115, .6, .5), th: prof(.06, .6, .5), ref: [s, 0, Math.sin(a) * .5], stiff: 34, k0: 6.5, grav: 5, seg: 18 }); }
    }
  }
  if (st === 'long') {
    crown(11, 40, [.02, .065, .05], .165);
    bangs([[-66, -14, .105], [-54, 0, .11], [-43, 3, .11], [-32, 4, .11], [-21, 4.5, .11], [-10, 5, .11], [1, 5, .11], [12, 5, .11], [23, 4.5, .11], [34, 4, .11], [45, 3, .11], [56, 0, .11], [67, -14, .105]], { p: .34 });
    side(1, { len: -.30, w: .118, tip: c[2], p: .4, st: .10 }); side(-1, { len: -.30, w: .118, tip: c[2], p: .4, st: .10 });
    for (let r = 0; r < 3; r++) back(13 - r, 16 - r * 22, [.03, .075, .085], .165, { half: r % 2, p: .42, je: 2, a0: 70, ol: .5 });
    for (let i = 0; i < 13; i++) { const a = (92 + i * 14.66) * D, p = [], L = 2.75 + J(.2); for (let k = 0; k < 9; k++) { const t = k / 8; p.push([Math.sin(a) * (.385 + .15 * t) * S, chin + (.36 - L * t) * S, (Math.cos(a) * (.38 + .18 * t) - .07 - .12 * Math.sin(t * 2.6)) * S]); } rope(p, { gp: t => smooth(.5, 1, t), w: prof(.155, .36, .85), th: prof(.05, .45, .9), ref: [Math.sin(a), 0, Math.cos(a)], stiff: 32, k0: 6.5, grav: 5, wind: .8, seg: 20 }); }
    const E = new Sculpt(.012); for (const s of [-1, 1]) { const b = sk(s * 42, 56, .02); E.cap([b[0], b[1] - .02 * S, b[2] - .01], [b[0] + s * .13 * S, b[1] + .42 * S, b[2] - .05 * S], .135 * S, .010 * S, { c: (x, y) => (y > b[1] + .30 * S ? '#f0a8b8' : c[0]), bone: HEAD, flat: .55, k: .018, mat: 2 }); } out.push(E.mesh(.0095));
    const E2 = new Sculpt(.006); for (const s of [-1, 1]) { const b = sk(s * 42, 56, .06); E2.cap([b[0] + s * .008 * S, b[1] + .03 * S, b[2] + .055 * S], [b[0] + s * .115 * S, b[1] + .32 * S, b[2] + .012 * S], .080 * S, .008 * S, { c: '#ff9fb0', bone: HEAD, flat: .4, mat: 0, ol: 0 }); } out.push(E2.mesh(.008));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const b = sk(s * 42, 56, .07); add([[b[0] + s * (-.05 + i * .02) * S, b[1] - .02 * S, b[2] + .06 * S], [b[0] + s * (-.01 + i * .03) * S, b[1] + .10 * S, b[2] + .09 * S], [b[0] + s * (.03 + i * .035) * S, b[1] + (.20 + i * .02) * S, b[2] + .05 * S]], .035, { p: .7, sphere: .3 }); }
    // 斜戴的狐面
    const m = sk(-74, 38, .27), M = new Sculpt(.010); M.ell(m, [.060 * S, .27 * S, .235 * S], { c: '#fffaf4', bone: HEAD, e: [0, 0, -.45] }); for (const q of [-1, 1]) { M.cap([m[0], m[1] + .12 * S, m[2] + q * .14 * S], [m[0] + .03 * S, m[1] + .38 * S, m[2] + q * .19 * S], .062 * S, .010 * S, { c: (x, y) => (y > m[1] + .27 * S ? '#d42030' : '#fffaf4'), bone: HEAD }); } M.cap([m[0] - .02 * S, m[1] - .08 * S, m[2]], [m[0] - .17 * S, m[1] - .18 * S, m[2]], .078 * S, .026 * S, { c: (x) => (x < m[0] - .155 * S ? '#2a1a20' : '#fffaf4'), bone: HEAD }); for (const q of [-1, 1]) { M.ell([m[0] - .060 * S, m[1] + .03 * S, m[2] + q * .11 * S], [.02 * S, .024 * S, .075 * S], { c: '#d42030', bone: HEAD, k: .001, e: [q * .5, 0, 0], ol: 0 }); M.ell([m[0] - .045 * S, m[1] + .14 * S, m[2] + q * .07 * S], [.02 * S, .030 * S, .028 * S], { c: '#d42030', bone: HEAD, k: .001, ol: 0 }); } out.push(M.mesh(.0072));
    ropes.push({ pts: [0, 1, 2, 3, 4].map(k => [m[0] + .04 * S, m[1] - (.10 + k * .20) * S, m[2] - (.16 + k * .03) * S]), bone: HEAD, c0: '#d42030', c1: '#f0c25a', w: t => S * (.022 + .02 * t), th: () => S * .010, ref: [-1, 0, 0], mat: 0, stiff: 20, k0: 5, grav: 4.5, wind: 1.2, sides: 4, seg: 10 });
  }
  if (st === 'ronin') {
    crown(11, 34, [.02, .085, .075], .165);
    bangs([[-68, -40, .125], [-54, -24, .14], [-40, -9, .145], [-26, 2, .145], [-9, -20, .13, { sw: 6 }], [10, 2, .145], [26, -5, .145], [41, -16, .14], [55, -30, .14], [68, -42, .12]], { part: 6, p: .66 });
    side(1, { len: -.12, w: .11, fl: .02 }); side(-1, { len: -.12, w: .11, fl: .02 });
    for (let r = 0; r < 3; r++) back(13 - r, 12 - r * 22, [.03, .105, .16 - r * .02], .155, { half: r % 2, p: .6, je: 6, a0: 72 });
    // 半束髮
    const tb = sk(180, 62, .10); out.push(solid(new THREE.TorusGeometry(.075 * S, .035 * S, 8, 14), { p: tb, e: [-.6, 0, 0], c: sp.collar2 || '#5a4ad0', bone: HEAD })); for (let i = 0; i < 7; i++) { const a = i / 6 * TAU, r = i < 6 ? .055 : 0, p = []; for (let k = 0; k < 7; k++) { const t = k / 6; p.push([tb[0] + Math.cos(a) * r * S * (1 + t * 3), tb[1] + (.22 * Math.sin(t * 2.8) - 1.05 * Math.pow(t, 1.6)) * S, tb[2] - (.06 + .44 * Math.sin(t * 1.7)) * S + Math.sin(a) * r * S]); } rope(p, { gp: t => smooth(.4, 1, t), w: prof(.085, .6, .5), th: prof(.045, .6, .5), ref: [Math.cos(a) * .6, .2, -1], stiff: 34, k0: 7, grav: 4.5, seg: 14 }); }
    for (let i = 0; i < 10; i++) { const a = (104 + i * 16.9) * D, p = [], L = 2.05 + J(.35); for (let k = 0; k < 8; k++) { const t = k / 7; p.push([Math.sin(a) * (.37 + .15 * t) * S, chin + (.32 - L * t) * S, (Math.cos(a) * (.37 + .22 * t) - .08) * S]); } rope(p, { gp: t => smooth(.45, 1, t), w: prof(.13, .6, .7), th: prof(.05, .6, .7), ref: [Math.sin(a), 0, Math.cos(a)], stiff: 28, k0: 6, grav: 4.5, seg: 17 }); }
  }
  if (st === 'oiran') {
    crown(11, 38, [.02, .075, .055], .165); bangs([[-62, -14, .13], [-46, -1, .14], [-28, 6, .145, { sw: -8 }], [-10, 10, .13, { sw: -10 }], [10, 10, .13, { sw: 10 }], [28, 6, .145, { sw: 8 }], [46, -1, .14], [62, -14, .13]], { part: 0, p: .6 }); side(1, { len: -.42, w: .12, tip: c[2], p: .5, st: .12 }); side(-1, { len: -.42, w: .12, tip: c[2], p: .5, st: .12 });
    for (let r = 0; r < 3; r++) back(13 - r, 10 - r * 20, [.03, .10, .10], .165, { half: r % 2, p: .5, je: 2, a0: 74, ol: .5 });
    const kn = sk(180, 62, .16); for (const s of [-1, 1]) for (const [q, w, d] of [[1, .15, 0], [.70, .12, -.10]]) out.push(lock([[kn[0], kn[1], kn[2]], [kn[0] + s * .20 * q * S, kn[1] + .22 * q * S, kn[2] + d * S], [kn[0] + s * .52 * q * S, kn[1] + .30 * q * S, kn[2] + d * S], [kn[0] + s * .62 * q * S, kn[1] + .02 * S, kn[2] + d * S], [kn[0] + s * .34 * q * S, kn[1] - .10 * S, kn[2] + d * S], [kn[0], kn[1] - .02 * S, kn[2]]], t => S * w * (.55 + .45 * Math.sin(PI * t)), t => S * w * .55, { c0: c[0], c1: c[1], seg: 22, sides: 10, center: [kn[0], kn[1], kn[2] + S], mat: 2, bone: HEAD, id: id++, sphere: .3 }));
    out.push(solid(new THREE.TorusGeometry(.13 * S, .05 * S, 10, 18), { p: kn, e: [.3, 0, 0], c: '#e02848', bone: HEAD })); const G = '#ffcf5a';
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = .35 + i * .34, L = (.80 - i * .05) * S, x = kn[0] + s * Math.cos(a) * .10 * S, y = kn[1] + Math.sin(a) * .06 * S, z = kn[2] + (.16 + i * .02) * S, dx = s * Math.cos(a * .8), dy = Math.sin(a * .8) * .85; out.push(lock([[x, y, z], [x + dx * L * .5, y + dy * L * .5, z], [x + dx * L, y + dy * L, z]], () => .016 * S, () => .016 * S, { c: G, seg: 3, sides: 6, center: [0, 0, 9], mat: 3, bone: HEAD })); out.push(solid(new THREE.SphereGeometry(.045 * S, 10, 8), { p: [x + dx * L, y + dy * L, z], c: i % 2 ? '#ff4a5a' : G, mat: 3, em: .2, bone: HEAD })); for (let k = 0; k < 3; k++) out.push(solid(new THREE.SphereGeometry(.024 * S, 8, 6), { p: [x + dx * L * .92, y + dy * L * .92 - (.08 + k * .075) * S, z], c: k === 2 ? '#ff4a5a' : G, mat: 3, bone: HEAD, ol: .5 })); }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const f = sk(s * 58, 36, .20), a = i / 6 * TAU; out.push(solid(new THREE.SphereGeometry(.060 * S, 10, 8), { p: [f[0] + Math.cos(a) * .070 * S * .6, f[1] + Math.sin(a) * .075 * S, f[2] + Math.cos(a) * .05 * S * -s], s: undefined, c: '#ff4a6a', bone: HEAD, ol: .6 })); if (!i) out.push(solid(new THREE.SphereGeometry(.045 * S, 10, 8), { p: [f[0] + s * .04 * S, f[1], f[2] + .03 * S], c: G, mat: 3, bone: HEAD, ol: 0 })); }
    for (let i = 0; i < 9; i++) { const a = (112 + i * 17) * D, p = []; for (let k = 0; k < 8; k++) { const t = k / 7; p.push([Math.sin(a) * (.38 + .26 * t) * S, chin + (.30 - 2.9 * t) * S, (Math.cos(a) * (.38 + .5 * t) - .08 - .25 * t) * S]); } rope(p, { gp: t => smooth(.4, 1, t), w: prof(.15, .5, .8), th: prof(.055, .5, .9) }); }
  }
  return { out, ropes };
}

export function headGeo(sp, chin, HS, bone) {
  const f = sp.f, b = new Sculpt(.10 * HS), H = (x, y, z) => [x * HS, chin + y * HS, z * HS], skin = { c: sp.skin, mat: 1, bone }; b.ell(H(0, .585, -.035), [.385 * HS, .405 * HS, .425 * HS], skin); b.ell(H(0, .395, .080), [(f ? .286 : .276) * HS, .285 * HS, .285 * HS], { ...skin, k: .20 * HS }); b.cap(H(0, .275, .135), H(0, f ? .052 : .058, .262), .205 * HS, (f ? .032 : .046) * HS, { ...skin, k: .17 * HS }); b.cap(H(0, .310, .360), H(0, .262, .402), .010 * HS, .015 * HS, { ...skin, k: .055 * HS }); if (!sp.ears) { b.ell(H(.390, .40, -.03), [.030 * HS, .088 * HS, .055 * HS], { ...skin, mir: bone, k: .02 * HS }); }
  const hg = b.mesh(.0328 * HS); { const N = hg.attributes.normal.array, P = hg.attributes.position.array, F = hg.attributes.aFx.array, n = V(); for (let i = 0; i < N.length / 3; i++) { F[i * 4 + 3] = N[i * 3 + 2]; n.set(P[i * 3] / .40, (P[i * 3 + 1] - chin - .42 * HS) / .56, P[i * 3 + 2] / .42).normalize(); const k = P[i * 3 + 2] > 0 ? .78 : .3; n.x = lerp(N[i * 3], n.x, k); n.y = lerp(N[i * 3 + 1], n.y, k); n.z = lerp(N[i * 3 + 2], n.z, k); n.normalize(); N[i * 3] = n.x; N[i * 3 + 1] = n.y; N[i * 3 + 2] = n.z; } } return hg;
}
