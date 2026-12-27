// 人物身體、和服、護具與武器的建模
import * as THREE from 'three';
import { Sculpt, mergeGeos, solid, surf, lock, C } from './sdf.js';
import { SoftSet } from './soft.js';
import { REG } from './face.js';
import { clamp, lerp, TAU, PI, smooth, RNG } from './util.js';

const D = PI / 180, V = (x, y, z) => new THREE.Vector3(x, y, z);
export const B = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, uaL: 5, faL: 6, haL: 7, uaR: 8, faR: 9, haR: 10, thL: 11, shL: 12, ftL: 13, thR: 14, shR: 15, ftR: 16, wpR: 17, wpL: 18 };
export const AL = 40 * D, HS = .268;
const ax = Math.cos(AL), ay = -Math.sin(AL);

// 骨架比例：約六頭身
export const metrics = f => f
  ? { hips: [0, .905, 0], spine: [0, 1.015, 0], chest: [0, 1.135, 0], neck: [0, 1.302, -.006], head: [0, 1.362, 0], hipX: .068, hipY: .878, knee: .470, ankle: .078, sw: .114, sh: 1.262, chin: 1.346, ua: .240, fa: .222 }
  : { hips: [0, .930, 0], spine: [0, 1.045, 0], chest: [0, 1.170, 0], neck: [0, 1.350, -.006], head: [0, 1.412, 0], hipX: .074, hipY: .902, knee: .484, ankle: .080, sw: .148, sh: 1.306, chin: 1.394, ua: .256, fa: .236 };

export const orient = (g, cen) => { // 讓面朝外
  const P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array; let s = 0;
  for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], e = cen(P[a], P[a + 1], P[a + 2]); s += (uy * vz - uz * vy) * (P[a] - e[0]) + (uz * vx - ux * vz) * (P[a + 1] - e[1]) + (ux * vy - uy * vx) * (P[a + 2] - e[2]); }
  if (s < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
  s = 0; for (let i = 0; i < N.length; i += 3) { const e = cen(P[i], P[i + 1], P[i + 2]); s += N[i] * (P[i] - e[0]) + N[i + 1] * (P[i + 1] - e[1]) + N[i + 2] * (P[i + 2] - e[2]); } if (s < 0) for (let i = 0; i < N.length; i++) N[i] = -N[i];
  return g;
};
const flip = g => { const I = g.index.array, N = g.attributes.normal.array; for (let i = 0; i < I.length; i += 3) { const q = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = q; } for (let i = 0; i < N.length; i++) N[i] = -N[i]; return g; };

// 沿曲線鋪的扁帶：w 半寬、th 厚；nrm(p,t) 給出朝外方向
export function band(pts, w, th, o = {}) {
  const cv = new THREE.CatmullRomCurve3(pts.map(p => V(...p)), !!o.closed, 'centripetal'), N = o.seg ?? 24, M = 8, pos = [], ind = [], uv = [], T = V(), O = V(), S = V(), p = V(), wf = typeof w === 'function' ? w : () => w;
  const K = [[-1, 0], [-.96, .8], [-.4, 1], [.4, 1], [.96, .8], [1, 0], [.9, -.6], [-.9, -.6]];
  for (let i = 0; i <= N; i++) { const t = i / N; cv.getPoint(t, p); cv.getTangent(t, T); O.set(...o.nrm([p.x, p.y, p.z], t)).normalize(); S.crossVectors(T, O).normalize(); O.crossVectors(S, T).normalize(); const W = wf(t); for (const [a, b] of K) { pos.push(p.x + S.x * a * W + O.x * b * th, p.y + S.y * a * W + O.y * b * th, p.z + S.z * a * W + O.z * b * th); uv.push(a * .5 + .5, t); } }
  for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const a = i * M + k, b = i * M + (k + 1) % M; ind.push(a, b, a + M, b, b + M, a + M); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(ind); g.computeVertexNormals(); const s = solid(g, { ...o, c: 0xffffff });
  const col = s.attributes.color.array; for (let i = 0; i < uv.length / 2; i++) { const c = C(o.cuv ? o.cuv(uv[i * 2], uv[i * 2 + 1]) : o.c); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; }
  if (o.boneuv) { const si = s.attributes.skinIndex.array, sw = s.attributes.skinWeight.array; for (let i = 0; i < uv.length / 2; i++) { const b = o.boneuv(uv[i * 2 + 1], pos[i * 3], pos[i * 3 + 1]); for (let q = 0; q < 4; q++) { si[i * 4 + q] = b[q * 2] ?? 0; sw[i * 4 + q] = b[q * 2 + 1] ?? 0; } } }
  { const P = s.attributes.position.array, Nn = s.attributes.normal.array; let d = 0; for (let i = 0; i <= N; i++) { cv.getPoint(i / N, p); for (let k = 0; k < M; k++) { const a = (i * M + k) * 3; d += (P[a] - p.x) * Nn[a] + (P[a + 1] - p.y) * Nn[a + 1] + (P[a + 2] - p.z) * Nn[a + 2]; } } if (d < 0) flip(s); }
  return s;
}

// ───── 武器 ─────
export function blade(len, wid, curve, wc, o) { // 有鎬線與刃文的刀身；材質 12 由著色器畫刃文
  const n = o.n ?? 22, pos = [], nor = [], uv = [], ind = [], mid = t => -curve * t * t, W = t => wid * (o.leaf ? Math.pow(Math.sin(PI * Math.pow(t * .955 + .045, .55)), .8) : 1 - .20 * t), th = t => wid * .15 * (1 - .45 * t), tip = t => t > .88 ? 1 - Math.pow((t - .88) / .12, 1.8) : 1;
  const row = (t, k) => { const z = mid(t), w = W(t), y = o.y0 + t * len, tp = o.leaf ? 1 : tip(t); return k === 0 ? [0, y, z - w * .5] : k === 1 ? [th(t), y, z - w * .5 + w * .36 * tp] : [0, y, z - w * .5 + w * tp]; };
  const sym = o.leaf; for (const s of [1, -1]) for (const [a, b, ua, ub] of [[0, 1, sym ? 1 : 0, .36], [1, 2, .36, 1]]) { const v0 = pos.length / 3; for (let i = 0; i <= n; i++) { const t = i / n, A = row(t, a), Bq = row(t, b), e = sym && a === 0 ? 1 : 0; const d = V(Bq[0] - A[0], 0, Bq[2] - A[2]).normalize(), nn = V(d.z, 0, -d.x); if (nn.x < 0) nn.negate(); pos.push(s * A[0], A[1], A[2], s * Bq[0], Bq[1], Bq[2]); nor.push(s * nn.x, 0, nn.z, s * nn.x, 0, nn.z); uv.push(ua, t, ub, t); } for (let i = 0; i < n; i++) { const p = v0 + i * 2; s > 0 ? ind.push(p, p + 2, p + 1, p + 1, p + 2, p + 3) : ind.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3)); g.setIndex(ind); const c1 = wc[0], c2 = wc[1]; let i = 0; const s = solid(g, { bone: o.bone, mat: 12, ol: .8, c: () => (uv[i++ * 2] > .9 ? c2 : c1) }); s.userData.uv = new Float32Array(uv); return s;
}
export function weaponGeo(kind, wc, bone) {
  const L = [], cyl = (r, h, y, c, o = {}) => solid(new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.n ?? 12, o.hs ?? 1), { p: [o.x || 0, y, o.z || 0], c, bone, ...o }), tor = (R, r, y, c, o = {}) => solid(new THREE.TorusGeometry(R, r, 8, o.n ?? 20), { e: [PI / 2, 0, 0], p: [0, y, 0], c, mat: 3, bone, ...o }), gold = '#e8b450';
  const wrap = (a, b) => (x, y, z) => { const an = Math.atan2(x, z) / TAU * 2, q = y * 26; return (Math.abs(((q + an) % 1 + 1) % 1 - .5) < .17) !== (Math.abs(((q - an) % 1 + 1) % 1 - .5) < .17) ? b : a; };
  if (kind === 'katana' || kind === 'odachi') {
    const k = kind === 'odachi' ? 1.32 : 1; L.push(blade(.92 * k, .050 * k, .11 * k, wc, { y0: .15, bone }), cyl(.0165, .27 * k, .010, wrap('#17101c', kind === 'odachi' ? '#8f86e8' : '#c8283a'), { n: 16, hs: 40, s: [.82, 1, 1.12] }), cyl(.016, .030, .163, gold, { mat: 3, s: [.6, 1, 1.5] }), cyl(.0195, .022, .010 - .135 * k, gold, { mat: 3, s: [.82, 1, 1.12] }), cyl(.0195, .014, .138, gold, { mat: 3 }));
    const ts = new THREE.CylinderGeometry(.052, .052, .009, 24); { const P = ts.attributes.position; for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), r = Math.hypot(P.getX(i), P.getZ(i)); if (r > .01) { const m = 1 - .10 * Math.pow(Math.abs(Math.sin(a * 2)), 3); P.setXYZ(i, P.getX(i) * m, P.getY(i), P.getZ(i) * m); } } } L.push(solid(ts, { p: [0, .149, 0], c: '#33262e', mat: 9, bone }), tor(.049, .0055, .149, gold, { n: 28 }));
  }
  if (kind === 'dual') L.push(blade(.45, .044, .055, wc, { y0: .085, bone, n: 14 }), cyl(.015, .16, .008, wrap('#231638', '#f0c040'), { n: 14, hs: 26, s: [.82, 1, 1.12] }), tor(.026, .0065, -.092, gold, { e: [0, 0, 0] }), solid(new THREE.BoxGeometry(.022, .013, .080), { p: [0, .088, 0], c: gold, mat: 3, bone }), cyl(.015, .02, .10, gold, { mat: 3, s: [.6, 1, 1.4] }));
  if (kind === 'spear') {
    L.push(cyl(.0145, 1.55, 0, (x, y) => (y > .52 ? '#dcecff' : y < -.68 ? gold : '#16244c'), { n: 12, hs: 40 }), blade(.46, .092, 0, wc, { y0: .78, bone, leaf: 1 }), tor(.030, .0095, .775, gold), tor(.022, .007, .70, gold), tor(.022, .007, .54, gold), tor(.020, .006, -.66, gold), solid(new THREE.ConeGeometry(.018, .07, 10), { e: [PI, 0, 0], p: [0, -.81, 0], c: gold, mat: 3, bone }));
    for (const s of [-1, 1]) L.push(lock([[0, .775, s * .012], [0, .800, s * .060], [0, .850, s * .098], [0, .915, s * .100]], t => .017 * (1 - t) + .0006, t => .008 * (1 - t) + .0004, { c: wc[0], c1: wc[1], seg: 9, sides: 6, center: [.3, .8, 0], bone, mat: 3 }));
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; L.push(lock([[Math.sin(a) * .016, .765, Math.cos(a) * .016], [Math.sin(a) * .040, .725, Math.cos(a) * .040], [Math.sin(a) * .046, .655, Math.cos(a) * .046]], t => .012 * (1 - t * .8), t => .006, { c: '#f4faff', c1: '#7fc0f0', seg: 5, sides: 5, center: [0, .72, 0], bone, mat: 0 })); }
  }
  if (kind === 'gohei') {
    L.push(cyl(.0135, 1.0, .12, (x, y) => (y > .5 || Math.abs(y + .30) < .03 ? gold : '#a81c24'), { hs: 30 }), solid(new THREE.SphereGeometry(.036, 16, 12), { p: [0, .64, 0], c: '#f4d070', mat: 3, em: .3, bone }), solid(new THREE.TorusGeometry(.092, .0095, 8, 32), { p: [0, .735, 0], c: '#f4d070', mat: 3, em: .25, bone }), solid(new THREE.SphereGeometry(.030, 14, 10), { p: [0, .735, 0], c: '#ff5a5a', em: .8, bone, mat: 3 }), solid(new THREE.ConeGeometry(.016, .06, 8), { p: [0, .855, 0], c: gold, mat: 3, bone }));
    for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; L.push(solid(new THREE.TorusGeometry(.022, .005, 6, 14), { p: [Math.cos(a) * .110, .735 + Math.sin(a) * .110, 0], c: gold, mat: 3, bone })); }
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) L.push(solid(new THREE.BoxGeometry(.058, .062, .005), { p: [s * (.052 + (i % 2) * .034), .58 - i * .056, s * .004 * i], c: '#ffffff', em: .16, bone, e: [0, s * .18, s * .12] }));
  }
  const ug = []; for (const g of L) ug.push(g.userData.uv || null); const g = mergeGeos(L), u = new Float32Array(g.attributes.position.count * 2); let o = 0; L.forEach((q, i) => { if (ug[i]) u.set(ug[i], o * 2); o += q.attributes.position.count; }); g.userData.uv = u; return g;
}

// ───── 羽織上身：由五圈輪廓內插的曲面 ─────
const cat = (a, t) => { const n = a.length - 1, f = clamp(t) * n, i = Math.min(f | 0, n - 1), u = f - i, p0 = a[Math.max(0, i - 1)], p1 = a[i], p2 = a[i + 1], p3 = a[Math.min(n, i + 2)], m1 = (p2 - p0) * .5, m2 = (p3 - p1) * .5, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2; };
export function jacket(J, f) {
  const s = J.sh, k = f ? 1 : 1.0, X = f ? [.054, .090, .124, .134, .124] : [.062, .110, .156, .166, .150], Z = f ? [.052, .070, .088, .102, .096] : [.058, .078, .100, .114, .106], CZ = [-.014, -.012, -.008, -.003, -.003], YS = [.056, .042, .008, -.080, -.196], YF = [.026, -.008, -.056, -.116, -.196], YB = [.074, .034, -.026, -.104, -.196], A = f ? [64, 42, 27, 24, 27] : [60, 38, 25, 22, 25];
  const a0 = v => cat(A, v) * D, pt = (a, v, off = 0) => { const si = Math.sin(a), co = Math.cos(a), sq = Math.sign(si) * Math.pow(Math.abs(si), .86), cq = Math.sign(co) * Math.pow(Math.abs(co), .92), sd = Math.pow(Math.abs(si), 1.6), rx = cat(X, v) * k + off, rz = cat(Z, v) * k + off + (f && co > 0 ? .012 * Math.exp(-Math.pow((v - .68) / .2, 2)) * co : 0); return [sq * rx, s + lerp(co > 0 ? cat(YF, v) : cat(YB, v), cat(YS, v), sd) + off * (1 - v) * .8, cat(CZ, v) + cq * rz]; };
  return { a0, pt, rx: X[4], rz: Z[4], cz: CZ[4], y: s - .196, A0: A[4] * D };
}
const armW = (x, y, J, s) => { const k = smooth(.55, 1.05, Math.abs(x) / (J.sw * 1.22)) * smooth(J.sh - .15, J.sh - .02, y) * .12; return x > 0 ? [2, 1 - k, 5, k] : [2, 1 - k, 8, k]; };

// 骨架尺寸、羽織輪廓與腰帶輪廓（烘焙與執行期共用）
export function bodyRig(sp) { const f = sp.f, J = metrics(f), w = f ? 1 : 1.17, yO = J.spine[1] - .012; return { J, sw: J.sw, chin: J.chin, jk: jacket(J, f), yO, ob: (y, o = 0) => { const t = clamp((y - yO + .062) / .124); return [(.0935 - .008 * t + .004 * Math.sin(t * PI)) * w + o, (.0800 - .006 * t + .004 * Math.sin(t * PI)) * w + o]; } }; }

export function buildSoft(sp, bd, pal) {
  const s = new SoftSet(), J = bd.J, f = sp.f, w = f ? 1 : 1.17, R4 = r => [r[0], r[1], r[2], r[3]], hl = sp.haoriLen ?? .50, { jk, yO, ob } = bd;
  // 羽織下襬：從上身最後一圈接續
  if (sp.haori !== 0) s.sheet({ cols: 13, rows: 8, bone: 2, rest: (u, v) => { const a = jk.A0 + u * (TAU - 2 * jk.A0), p = jk.pt(a, 1), r = 1 + (.40 + hl * .52) * Math.pow(v, .95); return [p[0] * r, p[1] - v * hl, (p[2] - jk.cz) * r * (1 + .10 * v) + jk.cz - .035 * v]; }, stiff: 105, k0: 13, sp: 1.6, wind: 1, uvOut: R4(REG.haori), uvIn: R4(REG.haoriIn), du: 72, dv: 28, th: .008, collide: 1, pad: .034, pleat: (u, v) => (Math.sin(u * TAU * 7 + 1 + Math.sin(v * 3) * .6) * .0044 + Math.sin(u * TAU * 17 + 2.1) * .0016) * smooth(.06, .7, v) - .0050 * Math.exp(-Math.pow((u - .5) / .010, 2)) * smooth(1, .5, v) });
  // 裙／袴
  const L = sp.skirtLen, long = L > .5, y0 = yO - .044, [rx, rz] = ob(y0, .002); s.sheet({ cols: 18, rows: long ? 9 : 6, closed: 1, bone: 0, skin: (u, v) => { const m = .88 * smooth(0, .38, v), l = smooth(-.55, .55, Math.sin(u * TAU)); return [[0, 1 - m], [B.thL, m * l], [B.thR, m * (1 - l)]]; }, rest: (u, v) => { const a = u * TAU, r = 1 + (long ? 1.02 : 1.15) * Math.pow(v, long ? .78 : .70); return [Math.sin(a) * rx * r, y0 - v * L, Math.cos(a) * rz * r * 1.02]; }, stiff: 125, k0: 27, sp: 1.2, wind: .42, wy: 0, grav: 6, collide: 1, pad: .010, pleat: (u, v) => { const q = (u * sp.cloth.pleats) % 1; return (q < .5 ? 1 - q * 2 : (q - .5) * 2) * .017 * smooth(0, .35, v) - .006; }, uvOut: R4(REG.skirt), uvIn: R4(REG.skirtIn), du: sp.cloth.pleats * 4, dv: long ? 15 : 10, th: .006 });
  // 袖：貼著手臂的筒，下緣有垂袋
  const SL = sp.sleeve ?? { len: .80, w: .125, d: .050 }; if (SL) for (const q of [1, -1]) {
    const dv = [q * ax, ay], pv = [q * -ay, ax], LL = J.ua + J.fa * SL.len; // pv：手臂上側
    s.sheet({ cols: 12, rows: 7, closed: 1, bone: q > 0 ? B.uaL : B.uaR, bone2: q > 0 ? B.faL : B.faR, mix: (u, v) => smooth(.45, .75, v), ks: u => .28 + .72 * smooth(-.35, .6, Math.cos(u * TAU)), rest: (u, v) => { const a = -q * u * TAU, cv = clamp(v / .1667), t = lerp(-.036 * w, .012, cv) + Math.max(0, v - .1667) / .8333 * (LL - .012), c = Math.cos(a), si = Math.sin(a), r0 = (.0525 * Math.sqrt(1 - Math.pow(1 - cv, 2) * .94) + .010 * v) * w, down = c < 0 ? SL.w * Math.pow(v, 1.25) * w * Math.pow(-c, .7) : 0, z = si * (r0 + SL.d * .45 * v), h = c * r0 - down - .006; return [q * J.sw * .97 + dv[0] * t + pv[0] * h, J.sh - .004 + dv[1] * t + pv[1] * h, z - .002]; }, stiff: 760, k0: 34, sp: 2.2, wind: .55, grav: 6.5, drag: 4.6, collide: 1, only: [4, 0, 2], pad: -.004, uvOut: R4(REG.sleeve), uvIn: R4(REG.sleeveIn), rot: 1, du: 44, dv: 26, th: .007, pleat: (u, v) => { const a = u * TAU, up = Math.cos(a) * .5 + .5; return (Math.sin(v * 26 + Math.sin(a) * 2.4) * .0034 * up * Math.exp(-Math.pow((v - .52) / .17, 2)) + Math.sin(a * 5 + v * 4) * .0022 * smooth(.35, 1, v)) - .0045 * Math.exp(-Math.pow((v - .30) / .05, 2)) * up; } });
  }
  for (const q of bd.ropes) { const n = q.seg, at = A => t => A[Math.round(t * n)]; s.rope({ ...q, w: at(q.W), th: at(q.T), gp: at(q.G), c0: pal[q.a], c1: pal[q.b], slot: [q.a, q.b] }); }
  if (sp.bow && f) for (const q of [-1, 1]) s.rope({ pts: [0, 1, 2, 3, 4, 5].map(k => [q * (.018 + k * .020), yO - .01 - k * .100, -.112 - k * .012]), bone: 1, c0: pal.obi, c1: pal.trim, slot: ['obi', 'trim'], gp: t => smooth(.7, 1, t), w: t => .022 + .020 * t, th: () => .003, ref: [0, 0, -1], mat: 0, flat: 1, sides: 6, seg: 16, stiff: 30, k0: 6, wind: 1.1 });
  if (sp.scarf) { // 圍巾：頸圈加兩條長尾
    for (const q of [-1, 1]) s.rope({ pts: Array.from({ length: 10 }, (_, k) => [q * (.040 + k * .012), J.sh + .040 - k * .105, -.085 - k * .045]), bone: 2, c0: pal[sp.scarf[0]], c1: pal[sp.scarf[1]], slot: sp.scarf, gp: t => smooth(.55, 1, t), w: t => .030 + .034 * t, th: () => .004, ref: [0, 0, -1], mat: 0, flat: 1, sides: 6, seg: 28, stiff: 15, k0: 3.6, grav: 2.2, wind: 1.55, drag: 5 });
  }
  if (sp.wrib) for (const q of [-1, 1]) s.rope({ pts: [0, 1, 2, 3, 4, 5].map(k => [q * (.012 + k * .008), sp.wrib.y - k * sp.wrib.d, -.01 - k * .012]), bone: B.wpR, c0: pal.rib0, c1: pal.rib1, slot: ['rib0', 'rib1'], w: t => .010 + .010 * t, th: () => .0025, ref: [0, 0, 1], mat: 0, flat: 1, sides: 6, seg: 16, stiff: 10, k0: 2.5, grav: 6, wind: 1.3 });
  s.build(); return s;
}
