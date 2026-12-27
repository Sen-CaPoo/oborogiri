// 場景物件的模型：樹、松、鳥居、石燈籠、岩石、殘柱……全部由程式生成
import * as THREE from 'three';
import { Sculpt, mergeGeos, solid, lock as lock0, surf, C, makeGeo } from './sdf.js';
import { TAU, PI, RNG, lerp, clamp, smooth } from './util.js';

const lock = (a, w, h, o) => lock0(a, w, h, { sway: 0, ...o }); // 建物預設不隨風擺
const box = (p, s, c, o = {}) => solid(new THREE.BoxGeometry(...s), { p, c, ...o }), cylg = (p, r0, r1, h, c, o = {}) => solid(new THREE.CylinderGeometry(r1, r0, h, o.n || 10), { p, c, ...o });
const limb = (pts, r0, r1, c, o = {}) => lock(pts, t => lerp(r0, r1, t), t => lerp(r0, r1, t), { c0: c, c1: o.c1 || c, seg: 8, sides: 7, center: [0, 0, 20], sway: .12, ...o });
const mixC = (a, b, t) => { a = C(a); b = C(b); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };

// 沿曲線的方樑，每面硬邊
function sweepBox(n, f, h, d, c, o = {}) {
  const pos = [], nor = [], ind = [], pt = i => f(i / n), fr = i => { const a = pt(Math.max(0, i - 1)), b = pt(Math.min(n, i + 1)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const H = u => typeof h === 'function' ? h(u) : h, Dp = u => typeof d === 'function' ? d(u) : d, face = (corner, nm) => { const o0 = pos.length / 3; for (let i = 0; i <= n; i++) { const p = pt(i), t = fr(i), up = [-t[1], t[0]], u = i / n; for (const q of corner) { const y = q[0] * H(u) / 2, z = q[1] * Dp(u) / 2; pos.push(p[0] + up[0] * y, p[1] + up[1] * y, z + (p[2] || 0)); nor.push(up[0] * nm[0], up[1] * nm[0], nm[1]); } if (i) { const k = o0 + i * 2; ind.push(k - 2, k - 1, k, k - 1, k + 1, k); } } };
  face([[1, 1], [1, -1]], [1, 0]); face([[-1, -1], [-1, 1]], [-1, 0]); face([[-1, 1], [1, 1]], [0, 1]); face([[1, -1], [-1, -1]], [0, -1]);
  for (const e of [0, n]) { const p = pt(e), t = fr(e), up = [-t[1], t[0]], s = e ? 1 : -1, o0 = pos.length / 3, u = e / n; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(p[0] + up[0] * a * H(u) / 2, p[1] + up[1] * a * H(u) / 2, b * Dp(u) / 2 + (p[2] || 0)); nor.push(t[0] * s, t[1] * s, 0); } s > 0 ? ind.push(o0, o0 + 1, o0 + 2, o0, o0 + 2, o0 + 3) : ind.push(o0, o0 + 2, o0 + 1, o0, o0 + 3, o0 + 2); }
  // 確保面朝外
  for (let i = 0; i < ind.length; i += 3) { const [a, b, q] = [ind[i] * 3, ind[i + 1] * 3, ind[i + 2] * 3], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[q] - pos[a], vy = pos[q + 1] - pos[a + 1], vz = pos[q + 2] - pos[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nor[a] + ny * nor[a + 1] + nz * nor[a + 2] < 0) { const t = ind[i + 1]; ind[i + 1] = ind[i + 2]; ind[i + 2] = t; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3)); g.setIndex(ind); return solid(g, { c, ...o });
}

// ───── 樹：深色核心＋葉簇貼片（貼片本身是一叢小葉） ─────
const blob = (rng, p, r, c, flat = .75) => { const g = new THREE.IcosahedronGeometry(1, 2), P = g.attributes.position.array, N = g.attributes.normal.array, s = rng.next() * 99; for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2], k = 1 + .18 * Math.sin(x * 4.1 + s) * Math.sin(y * 3.7 + s * 2); P[i] = x * k * r + p[0]; P[i + 1] = y * k * r * flat + p[1]; P[i + 2] = z * k * r + p[2]; N[i] = x; N[i + 1] = y; N[i + 2] = z; } return solid(g, { c, mat: 6, ex: .10, ol: 0 }); };
function cards(rng, p, r, cols, flat, n, sz) { // aFx：材質 10、uv 放在 y/z、w 為擺動
  const pos = [], nor = [], c = [], ind = [], fx = [], T = new THREE.Vector3(), N = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * (i + .5) / n, a = i * 2.39996 + rng.next() * .6, q = Math.sqrt(1 - y * y); if (y < -.62) continue; N.set(Math.cos(a) * q, y, Math.sin(a) * q); const k = r * (rng.next() < .22 ? rng.range(1.1, 1.38) : rng.range(.78, 1.08)); T.set(N.x * k + p[0], N.y * k * flat + p[1], N.z * k + p[2]);
    A.set(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).cross(N).normalize(); B.crossVectors(N, A).addScaledVector(N, rng.range(-.25, .55)).normalize(); const s = sz * rng.range(.75, 1.2), o = pos.length / 3, h = clamp((N.y * .5 + .5) * .85 + rng.range(-.12, .22)), ci = h * (cols.length - 1), i0 = Math.min(ci | 0, cols.length - 2), cc = mixC(cols[i0], cols[i0 + 1], ci - i0), qx = rng.next() < .5 ? 1 : 0;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const x = (u - .5) * s, z = (v - .5) * s; pos.push(T.x + A.x * x + B.x * z, T.y + A.y * x + B.y * z, T.z + A.z * x + B.z * z); nor.push(N.x, N.y, N.z); c.push(...cc); fx.push(10, qx ? u : 1 - u, v, .16); } ind.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const m = pos.length / 3, si = new Float32Array(m * 4), sw = new Float32Array(m * 4); for (let i = 0; i < m; i++) sw[i * 4] = 1; return makeGeo(pos, nor, c, si, sw, fx, ind);
}
export function tree(seed, cols, bark, o = {}) {
  const r = new RNG(seed), L = [], H = o.h ?? 4.2, b = [[0, -.1, 0], [r.range(-.3, .3), H * .32, r.range(-.25, .25)], [r.range(-.6, .6), H * .62, r.range(-.5, .5)], [r.range(-.7, .7), H * .85, r.range(-.6, .6)]]; L.push(limb(b, .32, .12, bark, { seg: 12, sides: 9 }));
  const clump = (P, q) => { L.push(blob(r, P, q * .74, mixC(cols[0], '#0a0610', .35), .66)); L.push(cards(r, P, q, cols, .58, Math.round(84 * q * q * (o.den ?? 1)), .92)); };
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + r.range(-.35, .35), R1 = r.range(1.0, 2.1), y = H * r.range(.62, .98); L.push(limb([b[1 + (i % 2)], [Math.cos(a) * R1 * .5, y - .35, Math.sin(a) * R1 * .5], [Math.cos(a) * R1, y, Math.sin(a) * R1]], .11, .035, bark)); clump([Math.cos(a) * R1, y + .22, Math.sin(a) * R1], r.range(.62, 1.05)); const a2 = a + r.range(.3, .6), R2 = R1 * r.range(1.05, 1.35); clump([Math.cos(a2) * R2, y - r.range(.15, .55), Math.sin(a2) * R2], r.range(.42, .66)); }
  clump([b[3][0], H + .55, b[3][2]], 1.15); clump([b[3][0] * .3 + .3, H * .80, b[3][2] * .3 + .3], .95);
  for (let i = 0; i < 5; i++) { const a = i * 1.35 + r.range(-.2, .2); L.push(limb([[0, .30, 0], [Math.cos(a) * .36, .10, Math.sin(a) * .36], [Math.cos(a) * .85, -.05, Math.sin(a) * .85]], .14, .03, bark)); } return mergeGeos(L);
}
export function pine(seed) { // 積雪松：一層層星狀枝盤
  const r = new RNG(seed), L = [limb([[0, -.1, 0], [.08, 1.6, 0], [-.05, 3.4, .05], [0, 5.4, 0]], .24, .05, '#2c2634')];
  for (let i = 0; i < 7; i++) {
    const t = i / 6, y = .95 + t * 4.2, R1 = lerp(1.70, .26, Math.pow(t, .92)), n = Math.round(lerp(11, 6, t)), ph = r.next() * TAU, dr = lerp(.62, .34, t), jit = Array.from({ length: n }, () => r.range(.80, 1.12));
    const rad = u => { const q = u * n, k = Math.floor(q) % n, f = q - Math.floor(q), tip = 1 - Math.pow(Math.abs(f - .5) * 2, 1.25); return R1 * (.58 + .42 * tip * jit[k]); };
    const mk = (off, sc, cfn) => { const g = surf(n * 6, 6, (u, v) => { const a = u * TAU + ph, R = rad(u) * v * sc, q = R / R1; return [Math.cos(a) * R, y + off + .50 * (1 - v) * lerp(1, .7, t) - dr * Math.pow(q, 1.7) * .9, Math.sin(a) * R]; }, { close: 1, ex: .04, ol: .8, cuv: cfn }); const N = g.attributes.normal.array; let s = 0; for (let k = 1; k < N.length; k += 3) s += N[k]; if (s < 0) { const I = g.index.array; for (let k = 0; k < I.length; k += 3) { const q = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = q; } for (let k = 0; k < N.length; k++) N[k] = -N[k]; } return g; };
    L.push(mk(0, 1, (u, v) => mixC('#10202e', '#39687a', Math.pow(v, 2)))); L.push(mk(.075, .84, (u, v) => { const q = u * n, f = Math.abs(q - Math.floor(q) - .5) * 2; return mixC('#eef4ff', '#8fa6d6', clamp(v * .55 + f * v * .55)); }));
  } return mergeGeos(L);
}

export function torii(c = '#c8322a', broken) {
  const L = [], dk = '#1e1824', W = 2.1, up = u => Math.pow(Math.abs(u - .5) * 2, 2.4) * .46, gold = '#e8b850';
  for (const s of [-1, 1]) { const h = broken && s > 0 ? 2.2 : 4.2; L.push(lock([[s * W * 1.03, 0, 0], [s * W, h * .5, 0], [s * W * .975, h, 0]], t => lerp(.24, .19, t), t => lerp(.24, .19, t), { c, seg: 8, sides: 14, center: [s * W, 0, 9] }), cylg([s * W * 1.03, .26, 0], .33, .29, .52, dk, { n: 14 }), cylg([s * W * 1.03, .06, 0], .44, .40, .14, '#5a6474', { n: 14 }), cylg([s * W * 1.02, .54, 0], .30, .30, .05, gold, { n: 14, mat: 3 })); if (!(broken && s > 0)) L.push(box([s * W, 3.35, .15], [.14, .36, .07], '#8a1f1e', { e: [0, 0, s * .12] })); }
  if (!broken) {
    L.push(sweepBox(2, u => [(u - .5) * 5.2, 3.35], .30, .24, c), sweepBox(28, u => [(u - .5) * 6.3, 4.20 + up(u) * .92], .24, .34, c), sweepBox(28, u => [(u - .5) * 6.7, 4.42 + up(u)], u => .20 + .05 * Math.abs(u - .5), .50, dk), sweepBox(28, u => [(u - .5) * 6.78, 4.55 + up(u) * 1.01], .07, .62, '#2c2636'));
    for (const s of [-1, 1]) L.push(box([s * 3.36, 4.88, 0], [.05, .30, .52], gold, { mat: 3, e: [0, 0, s * -.30] }), box([s * 2.60, 3.35, 0], [.05, .32, .27], gold, { mat: 3 }));
    L.push(box([0, 3.80, 0], [.44, .66, .16], dk), box([0, 3.80, .085], [.34, .56, .03], gold, { mat: 3 }), box([0, 3.80, .105], [.24, .46, .02], '#241a2a'));
    const Y = u => 3.14 - Math.sin(u * PI) * .40; for (let k = 0; k < 2; k++) { const p = []; for (let i = 0; i <= 40; i++) { const u = i / 40, r = .045 * (.45 + .75 * Math.sin(u * PI)), a = u * 34 + k * PI; p.push([(u - .5) * 3.8, Y(u) + Math.cos(a) * r, .02 + Math.sin(a) * r]); } L.push(lock(p, t => .035 + .035 * Math.sin(t * PI), t => .035 + .035 * Math.sin(t * PI), { c0: '#ecdcae', c1: '#d8c48c', seg: 70, sides: 6, center: [0, 9, 0], ol: .7, sway: 0 })); }
    for (let i = 0; i < 5; i++) { const u = (i + .5) / 5, x = (u - .5) * 3.8, y = Y(u) - .06; if (i % 2 === 0) for (let k = 0; k < 4; k++) L.push(box([x + (k % 2 ? .055 : -.030), y - .10 - k * .115, .05], [.13, .125, .012], '#ffffff', { em: .10, ex: .10 * k })); else L.push(lock([[x, y, .03], [x, y - .24, .04], [x, y - .46, .03]], t => .03 + .035 * t, t => .03 + .02 * t, { c: '#ecdcae', c1: '#b89c5c', seg: 6, sides: 7, center: [x, y, -3], sway: .3 })); }
  } else L.push(box([-1.2, .25, .5], [2.6, .28, .24], c), box([1.3, .14, -.6], [1.8, .24, .34], dk), box([.1, .10, 1.1], [.9, .16, .2], c, { e: [0, .6, 0] }));
  return mergeGeos(L);
}

export function lantern(snow, c = '#566072') { // 春日燈籠：蕨手、火袋格子、蓮瓣基座
  const g = '#ffb45a', d = '#3e4656', L = [], hex = (y, r0, r1, h, cc, o = {}) => cylg([0, y, 0], r0, r1, h, cc, { n: 6, ...o });
  L.push(hex(.07, .44, .42, .14, d), hex(.20, .37, .25, .13, c)); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .52; L.push(lock([[Math.cos(a) * .15, .25, Math.sin(a) * .15], [Math.cos(a) * .28, .28, Math.sin(a) * .28], [Math.cos(a) * .36, .19, Math.sin(a) * .36]], t => .10 * Math.sin(PI * Math.min(1, t * .8 + .2)), () => .03, { c, c1: d, seg: 5, sides: 6, center: [0, -2, 0] })); }
  L.push(cylg([0, .58, 0], .125, .110, .66, c, { n: 14 })); for (const y of [.36, .58, .82]) L.push(cylg([0, y, 0], .145, .145, .045, d, { n: 14 }));
  L.push(hex(.93, .15, .34, .11, c), hex(1.01, .36, .36, .055, d), cylg([0, 1.21, 0], .20, .20, .34, g, { n: 6, em: 2.7, ol: .2 }));
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, x = Math.cos(a) * .245, z = Math.sin(a) * .245; L.push(cylg([x, 1.21, z], .032, .032, .36, d, { n: 6 })); const b = a + PI / 6; for (const q of [-.06, .06]) L.push(box([Math.cos(b) * .20 - Math.sin(b) * q, 1.21, Math.sin(b) * .20 + Math.cos(b) * q], [.014, .34, .014], d, { ol: .2 })); L.push(box([Math.cos(b) * .20, 1.21, Math.sin(b) * .20], [.014, .018, .22], d, { ol: .2, e: [0, -b, 0] })); }
  const rc = snow ? '#d4e0f6' : c, rg = surf(36, 8, (u, v) => { const a = u * TAU, k = ((u * 6) % 1), m = Math.cos((k - .5) * TAU / 6) / Math.cos(TAU / 12), cr = Math.pow(Math.abs(k - .5) * 2, 3), R = lerp(.07, .56, v) / m * (1 + .03 * cr); return [Math.cos(a + PI / 6) * R, 1.72 - .24 * Math.pow(v, .62) + .085 * cr * Math.pow(v, 3), Math.sin(a + PI / 6) * R]; }, { close: 1, cuv: (u, v) => { const k = (u * 6) % 1, e = Math.min(k, 1 - k); return v > .93 ? d : e < .055 ? mixC(rc, '#aab6c8', .5) : mixC(rc, snow ? '#ffffff' : '#50705c', snow ? .4 : clamp(.75 - v) * .8); } });
  { const N = rg.attributes.normal.array; let s = 0; for (let k = 1; k < N.length; k += 3) s += N[k]; if (s < 0) { const I = rg.index.array; for (let k = 0; k < I.length; k += 3) { const q = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = q; } for (let k = 0; k < N.length; k++) N[k] = -N[k]; } } L.push(rg, hex(1.44, .50, .50, .035, d));
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + PI / 6, X = Math.cos(a), Z = Math.sin(a); L.push(lock([[X * .54, 1.53, Z * .54], [X * .63, 1.58, Z * .63], [X * .62, 1.65, Z * .62], [X * .565, 1.63, Z * .565]], t => .032 * (1 - t * .4), t => .032 * (1 - t * .4), { c: rc, seg: 7, sides: 6, center: [0, 0, 0] })); }
  L.push(cylg([0, 1.745, 0], .10, .07, .06, d, { n: 10 }), solid(new THREE.SphereGeometry(.085, 12, 10), { p: [0, 1.82, 0], c: rc }), solid(new THREE.ConeGeometry(.045, .10, 10), { p: [0, 1.92, 0], c: rc })); return mergeGeos(L);
}

export function rock(seed, c0, c1, snow) {
  const s = new Sculpt(.13), r = new RNG(seed), col = (x, y, z, nx, ny) => { const n = Math.sin(x * 5.1 + seed) * Math.sin(z * 4.7 + y * 3) * .5; return ny + n * .35 > .55 ? c1 : ny > .1 ? mixC(c0, c1, .22 + n * .2) : c0; };
  for (let i = 0; i < 7; i++) s.box([r.range(-.5, .5), r.range(-.05, .36), r.range(-.34, .34)], [r.range(.20, .46), r.range(.20, .44), r.range(.20, .40)], .035, { e: [r.next() * 3, r.next() * 3, r.next() * 3], c: col }); for (let i = 0; i < 3; i++) { const a = r.next() * TAU; s.box([Math.cos(a) * .85, .06, Math.sin(a) * .7], [r.range(.10, .18), r.range(.08, .16), r.range(.10, .18)], .02, { e: [r.next() * 3, r.next() * 3, 0], c: col, k: .02 }); }
  if (snow) s.ell([0, .46, 0], [.60, .20, .46], { c: '#f0f6ff', k: .10 }); return s.mesh(.068);
}
export function hokora() {
  const w = '#6a4030', L = [box([0, .10, 0], [1.75, .2, 1.45], '#6c7686'), box([0, .26, 0], [1.5, .16, 1.2], '#808b9c'), box([0, .88, 0], [1.0, 1.1, .8], w), box([0, .88, .41], [.62, .78, .03], '#ffcf7a', { em: 1.5, ol: .3 })];
  for (let i = -2; i <= 2; i++) L.push(box([i * .13, .88, .43], [.026, .8, .03], '#3a2018'), box([0, .88 + i * .16, .43], [.64, .026, .03], '#3a2018')); for (const x of [-1, 1]) for (const z of [-1, 1]) L.push(box([x * .52, .88, z * .42], [.09, 1.16, .09], '#8a3024'));
  const roof = (y, W, Dp, c, th) => { for (const s of [-1, 1]) L.push(sweepBox(12, u => [s * lerp(.02, W, u), y + .62 * Math.pow(1 - u, 1.35) + .12 * Math.pow(u, 4)], th, Dp, c)); }; roof(1.42, .98, 1.62, '#2e3450', .085); roof(1.51, .94, 1.50, '#3c4464', .06);
  for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) L.push(lock([[s * .06, 2.15, i * .17 + .02], [s * .45, 1.80, i * .17 + .02], [s * .95, 1.66, i * .17 + .02]], () => .028, () => .028, { c: '#4a5478', seg: 6, sides: 5, center: [0, -3, 0], ol: .4 }));
  L.push(box([0, 2.20, .02], [.20, .16, 1.78], '#c8a050', { mat: 3 })); for (const z of [-.80, .84]) for (const s of [-1, 1]) L.push(box([s * .16, 2.42, z], [.07, .52, .05], '#c8a050', { mat: 3, e: [0, 0, s * -.62] })); L.push(lock([[-.45, 1.44, .50], [0, 1.30, .54], [.45, 1.44, .50]], t => .035 + .03 * Math.sin(t * PI), t => .035 + .03 * Math.sin(t * PI), { c: '#ecdcae', seg: 12, sides: 6, center: [0, 1.4, -3] })); return mergeGeos(L);
}
export function pillar(seed) { // 有凹槽的殘柱
  const r = new RNG(seed), h = r.range(1.6, 3.2), c = '#7c76b4', c2 = '#b4aee4', L = [box([0, .12, 0], [1.2, .24, 1.2], '#5a5494'), cylg([0, .32, 0], .50, .42, .18, c2, { n: 24 })];
  const g = surf(48, 10, (u, v) => { const a = u * TAU, f = .5 + .5 * Math.cos(u * TAU * 12), brk = v > .85 ? (v - .85) / .15 : 0, R = (.36 - .03 * v) * (1 - .07 * Math.pow(f, 2)) * (1 - brk * .10); return [Math.cos(a) * R, .38 + h * v - brk * (.22 + .30 * Math.sin(a * 1.0 + seed) + .10 * Math.sin(a * 5)), Math.sin(a) * R]; }, { close: 1, cuv: (u, v) => mixC(c, c2, v > .97 ? .9 : .5 - .5 * Math.cos(u * TAU * 12)) }); { const N = g.attributes.normal.array, P = g.attributes.position.array; let s = 0; for (let k = 0; k < N.length; k += 3) s += N[k] * P[k] + N[k + 2] * P[k + 2]; if (s < 0) { const I = g.index.array; for (let k = 0; k < I.length; k += 3) { const q = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = q; } for (let k = 0; k < N.length; k++) N[k] = -N[k]; } } L.push(g, cylg([0, h * .5 + .2, 0], .30, .29, h * .92, '#4a4488', { n: 12, ol: 0 }));
  for (let i = 0; i < 4; i++) { const a = r.next() * TAU, d = r.range(.75, 1.2); L.push(box([Math.cos(a) * d, r.range(.06, .16), Math.sin(a) * d], [r.range(.2, .45), r.range(.16, .3), r.range(.2, .45)], r.next() < .5 ? c : c2, { e: [r.range(-.3, .3), r.next() * 3, r.range(-.3, .3)] })); } return mergeGeos(L);
}
export function leafTex(paint) { // 一叢小葉的貼圖：RG 為明暗與邊緣、A 為輪廓
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), r = new RNG(31); for (let i = 0; i < 17; i++) { const a = i * 2.39996, d = Math.sqrt((i + .5) / 17) * N * .35, s = r.range(27, 44), v = Math.round(r.range(120, 255)); g.save(); g.translate(N / 2 + Math.cos(a) * d, N / 2 + Math.sin(a) * d); g.rotate(r.next() * TAU); g.scale(1, r.range(.6, 1)); g.fillStyle = `rgb(${v * .55 | 0},${v * .55 | 0},${v * .55 | 0})`; paint(g, s * 1.08); g.fill(); g.fillStyle = `rgb(${v},${v},${v})`; paint(g, s * .90); g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}
