// 離線雕塑工具組（只在烘焙時執行，不會被網頁載入）
// 顏色一律用「色票槽位」：C('gold') 或 C2('hair0','hair2')；換裝時只要換色票，不必重新烘焙。
import * as THREE from 'three';
import { Sculpt, makeGeo, mergeGeos, solid, surf, lock } from '../js/sdf.js';
import { clamp, lerp, TAU, PI, smooth, RNG } from '../js/util.js';
import { MeshBVH } from 'three-mesh-bvh';
import { MeshoptSimplifier } from 'meshoptimizer';
export { THREE, Sculpt, makeGeo, mergeGeos, solid, surf, lock, clamp, lerp, TAU, PI, smooth, RNG };
export const V = (x, y, z) => new THREE.Vector3(x, y, z), D = PI / 180, S = Math.sin, K = Math.cos;

// ───── 色票 ─────
export const SLOTS = []; const SI = new Map();
const si = n => { let i = SI.get(n); if (i === undefined) { SI.set(n, i = SLOTS.length); SLOTS.push(n); } return i; };
export const C = n => { const i = si(n); return [i, i, 0]; }, C2 = (a, b, t = 0) => [si(a), si(b), clamp(t)];

// ───── 雜訊與皺褶 ─────
const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k); let r = 0; for (let c = 0; c < 8; c++) r += h3(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2)) * (c & 1 ? u : 1 - u) * (c >> 1 & 1 ? v : 1 - v) * (c >> 2 ? w : 1 - w); return r; };
export const ridge = (x, y, z) => 1 - Math.abs(noise(x, y, z) * 2 - 1); // 布褶用的脊狀雜訊
export const bump = (x, c, w) => Math.exp(-Math.pow((x - c) / w, 2));

// ───── 網格處理 ─────
const each = (g, f) => { const P = g.attributes.position.array, N = g.attributes.normal.array; for (let i = 0; i < P.length / 3; i++) f(i, P, N); return g; };
export function normals(g, blend = 1) { const N0 = g.attributes.normal.array.slice(); g.computeVertexNormals(); const N = g.attributes.normal.array; if (blend < 1) for (let i = 0; i < N.length; i++) N[i] = lerp(N0[i], N[i], blend); return g; }
export function displace(g, fn) { each(g, (i, P, N) => { const o = i * 3, d = fn(P[o], P[o + 1], P[o + 2], N[o], N[o + 1], N[o + 2]); P[o] += N[o] * d; P[o + 1] += N[o + 1] * d; P[o + 2] += N[o + 2] * d; }); return normals(g); }
export async function simplify(g, ratio, err = .002) { // 保留輪廓與色塊邊界的減面
  await MeshoptSimplifier.ready; const P = g.attributes.position.array, n = P.length / 3, A = new Float32Array(n * 6), N = g.attributes.normal.array, Q = g.attributes.color.array; for (let i = 0; i < n; i++) { A[i * 6] = N[i * 3]; A[i * 6 + 1] = N[i * 3 + 1]; A[i * 6 + 2] = N[i * 3 + 2]; A[i * 6 + 3] = Q[i * 3]; A[i * 6 + 4] = Q[i * 3 + 1]; A[i * 6 + 5] = Q[i * 3 + 2]; }
  const idx = Uint32Array.from(g.index.array), t = Math.floor(idx.length / 3 * ratio) * 3, [out] = MeshoptSimplifier.simplifyWithAttributes(idx, P, 3, A, 6, [.35, .35, .35, .5, .5, .5], null, t, err, []); return compact(g, out);
}
export function compact(g, ind) { const n = g.attributes.position.count, map = new Int32Array(n).fill(-1), keep = [], I = new Array(ind.length); for (let i = 0; i < ind.length; i++) { const a = ind[i]; if (map[a] < 0) { map[a] = keep.length; keep.push(a); } I[i] = map[a]; } const take = (nm, s) => { const a = g.attributes[nm].array, o = new Float32Array(keep.length * s); keep.forEach((k, i) => { for (let q = 0; q < s; q++) o[i * s + q] = a[k * s + q]; }); return o; }; const r = makeGeo(take('position', 3), take('normal', 3), take('color', 3), take('skinIndex', 4), take('skinWeight', 4), take('aFx', 4), I); if (g.userData.uv) { const u = g.userData.uv, o = new Float32Array(keep.length * 2); keep.forEach((k, i) => { o[i * 2] = u[k * 2]; o[i * 2 + 1] = u[k * 2 + 1]; }); r.userData.uv = o; } return r; }
// SDF → 網格 → 位移 → 減面
export async function sdf(s, h, o = {}) { let g = s.mesh(h, { boneBlend: o.bb }); if (o.disp) displace(g, o.disp); if (o.after) o.after(g); return o.keep === 1 ? g : simplify(g, o.keep ?? .35, o.err ?? .0025); }
export const recolor = (g, fn) => { const Q = g.attributes.color.array, F = g.attributes.aFx.array; each(g, (i, P, N) => { const c = fn(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], F, i * 4); if (c) { Q[i * 3] = c[0]; Q[i * 3 + 1] = c[1]; Q[i * 3 + 2] = c[2]; } }); return g; };
export const skinBy = (g, fn) => { const I = g.attributes.skinIndex.array, W = g.attributes.skinWeight.array; each(g, (i, P) => { const b = fn(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); for (let q = 0; q < 4; q++) { I[i * 4 + q] = b[q * 2] ?? 0; W[i * 4 + q] = b[q * 2 + 1] ?? 0; } }); return g; };
export const xf = (g, m) => { g.applyMatrix4(m); return g; };
export const place = (g, p, e, s = 1) => xf(g, new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(e || [0, 0, 0]))), Array.isArray(s) ? V(...s) : V(s, s, s)));
export const mirror = (g, bones) => { g = g.clone(); g.userData = { ...g.userData }; const P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, B = g.attributes.skinIndex.array; for (let i = 0; i < P.length; i += 3) { P[i] = -P[i]; N[i] = -N[i]; } for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } if (bones) for (let i = 0; i < B.length; i++) B[i] = bones[B[i]] ?? B[i]; return g; };

// ───── 甲片與布片：f(u,v) 給中心面；h(u,v) 浮雕高度；邊緣自動收圓 ─────
export function slab(nu, nv, f, o = {}) {
  const th = o.th ?? .004, bv = o.bevel ?? .08, e = 1e-3, P = [], Nn = [], ind = [], col = [], W = nu + 1, H = nv + 1, a = V(), b = V(), n = V(); let flipN = 1;
  const nrm = (u, v) => { const u0 = Math.max(0, u - e), u1 = Math.min(1, u + e), v0 = Math.max(0, v - e), v1 = Math.min(1, v + e), p = f(u0, v), q = f(u1, v), r = f(u, v0), s = f(u, v1); a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); b.set(s[0] - r[0], s[1] - r[1], s[2] - r[2]); return n.crossVectors(a, b).normalize().multiplyScalar(flipN); };
  const edge = (u, v) => { const du = o.closed ? 1 : Math.min(u, 1 - u) / bv, dv = Math.min(v, 1 - v) / (o.bevelV ?? bv), d = clamp(Math.min(du, dv)); return Math.sqrt(1 - (1 - d) * (1 - d)); };
  { let cx = 0, cy = 0, cz = 0, d = 0; const g = []; for (let j = 1; j < 8; j++) for (let i = 1; i < 8; i++) { const p = f(i / 8, j / 8); g.push([p, i / 8, j / 8]); cx += p[0] / 49; cy += p[1] / 49; cz += p[2] / 49; } if (o.cen) [cx, cy, cz] = o.cen; for (const [p, u, v] of g) { const m = nrm(u, v); d += m.x * (p[0] - cx) + m.y * (p[1] - cy) + m.z * (p[2] - cz); } if (d < 0) flipN = -1; } // 自動判斷凸面朝外
  const warp = t => o.even ? t : t < .5 ? .5 * Math.pow(t * 2, 1.35) : 1 - .5 * Math.pow((1 - t) * 2, 1.35); // 邊緣加密
  for (let s = 0; s < 2; s++) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const u = o.closed ? i / nu : warp(i / nu), v = warp(j / nv), p = f(u, v), m = nrm(u, v), k = edge(u, v), d = s ? -th * .5 * k : th * .5 * k + (o.hgt ? o.hgt(u, v) * k : 0); P.push(p[0] + m.x * d, p[1] + m.y * d, p[2] + m.z * d); Nn.push(m.x * (s ? -1 : 1), m.y * (s ? -1 : 1), m.z * (s ? -1 : 1)); col.push(...(s && o.cin ? o.cin : typeof o.c === 'function' ? o.c(u, v) : o.c)); }
  const Q = W * H; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = j * W + i, q = p + 1, r = p + W, s = r + 1; if (flipN > 0) ind.push(p, q, r, q, s, r, Q + p, Q + r, Q + q, Q + q, Q + r, Q + s); else ind.push(p, r, q, q, r, s, Q + p, Q + q, Q + r, Q + q, Q + s, Q + r); }
  const N = P.length / 3, sk = new Float32Array(N * 4), sw = new Float32Array(N * 4), fx = new Float32Array(N * 4); for (let i = 0; i < N; i++) { sk[i * 4] = o.bone ?? 0; sw[i * 4] = 1; fx[i * 4] = o.mat ?? 0; fx[i * 4 + 1] = o.em ?? 0; fx[i * 4 + 2] = o.ol ?? .8; }
  const g = makeGeo(P, Nn, col, sk, sw, fx, ind); if (o.hgt || o.renorm) { normals(g); if (o.closed) weldSeam(g, W, H, nu); } if (o.matf) { const F = g.attributes.aFx.array; for (let s = 0, q = 0; s < 2; s++) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++, q++) F[q * 4] = o.matf(i / nu, j / nv); } if (o.uv) { const r = o.uv, q = new Float32Array(N * 2); for (let s = 0, i = 0; s < 2; s++) for (let j = 0; j < H; j++) for (let k = 0; k < W; k++, i++) { const u = o.closed ? k / nu : warp(k / nu), v = warp(j / nv); q[i * 2] = r[0] + (r[2] - r[0]) * u; q[i * 2 + 1] = 1 - (r[1] + (r[3] - r[1]) * (1 - v)); } g.userData.uv = q; } if (o.skin) skinBy(g, o.skin); return g;
}
const weldSeam = (g, W, H, nu) => { const N = g.attributes.normal.array; for (let s = 0; s < 2; s++) for (let j = 0; j < H; j++) { const a = (s * W * H + j * W) * 3, b = a + nu * 3; for (let q = 0; q < 3; q++) N[a + q] = N[b + q] = (N[a + q] + N[b + q]) / 2; } };

// ───── 線狀物 ─────
export const curve = (pts, closed) => new THREE.CatmullRomCurve3(pts.map(p => V(...p)), !!closed, 'centripetal');
export function tube(pts, r, o = {}) { // 圓管；r 可為函式；twist 產生麻繩紋
  const cv = pts.getPoint ? pts : curve(pts, o.closed), N = o.seg ?? 24, M = o.sides ?? 8, P = [], ind = [], col = [], rf = typeof r === 'function' ? r : () => r, F = cv.computeFrenetFrames(N, !!o.closed), p = V(), tw = o.twist || 0, st = o.strands || 3, dp = o.depth ?? .22;
  if (o.up) { let u = V(...o.up); for (let i = 0; i <= N; i++) { const T = F.tangents[i], b = V().crossVectors(T, u).normalize(); F.binormals[i].copy(b); F.normals[i].crossVectors(b, T).normalize(); } }
  const ce = []; for (let i = 0; i <= N; i++) { const t = i / N; cv.getPointAt(t, p); ce.push(p.clone()); for (let k = 0; k < M; k++) { const a = k / M * TAU, R = rf(t) * (tw ? 1 - dp + dp * Math.pow(Math.abs(Math.cos((a + t * tw) * st / 2)), .6) : 1), x = K(a) * R, y = S(a) * R * (o.flat ?? 1), n = F.normals[i], b = F.binormals[i]; P.push(p.x + n.x * x + b.x * y, p.y + n.y * x + b.y * y, p.z + n.z * x + b.z * y); col.push(...(typeof o.c === 'function' ? o.c(t, a) : o.c)); } }
  for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const a = i * M + k, b = i * M + (k + 1) % M; ind.push(a, b, a + M, b, b + M, a + M); }
  if (!o.closed && !o.open) for (const e of [0, 1]) { const c = P.length / 3; cv.getPointAt(e, p); P.push(p.x, p.y, p.z); col.push(...(typeof o.c === 'function' ? o.c(e, 0) : o.c)); for (let k = 0; k < M; k++) { const a = e * N * M + k, b = e * N * M + (k + 1) % M; e ? ind.push(c, a, b) : ind.push(c, b, a); } }
  const g = raw(P, ind, col, { ...o, skin: null }), nn = g.attributes.normal.array; let d = 0; for (let i = 0; i <= N; i++) for (let k = 0; k < M; k++) { const a = (i * M + k) * 3; d += (P[a] - ce[i].x) * nn[a] + (P[a + 1] - ce[i].y) * nn[a + 1] + (P[a + 2] - ce[i].z) * nn[a + 2]; } if (d < 0) flipG(g); if (o.skin) skinBy(g, o.skin); return g;
}
export function raw(P, ind, col, o = {}) { const N = P.length / 3, sk = new Float32Array(N * 4), sw = new Float32Array(N * 4), fx = new Float32Array(N * 4); for (let i = 0; i < N; i++) { sk[i * 4] = o.bone ?? 0; sw[i * 4] = 1; fx[i * 4] = o.mat ?? 0; fx[i * 4 + 1] = o.em ?? 0; fx[i * 4 + 2] = o.ol ?? .7; } const g = makeGeo(P, new Float32Array(N * 3), col, sk, sw, fx, ind); g.computeVertexNormals(); { let d = 0; const n = g.attributes.normal.array; if (o.out) { for (let i = 0; i < N; i++) d += (P[i * 3] - o.out[0]) * n[i * 3] + (P[i * 3 + 1] - o.out[1]) * n[i * 3 + 1] + (P[i * 3 + 2] - o.out[2]) * n[i * 3 + 2]; if (d < 0) flipG(g); } } if (o.skin) skinBy(g, o.skin); return g; }
export const flipG = g => { const I = g.index.array, N = g.attributes.normal.array; for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } for (let i = 0; i < N.length; i++) N[i] = -N[i]; return g; };
export function lathe(prof, o = {}) { // 旋轉體；prof = [[半徑, 高], …]，沿 y 軸
  const M = o.n ?? 24, P = [], ind = [], col = [], cv = o.sharp ? null : new THREE.CatmullRomCurve3(prof.map(q => V(q[0], q[1], 0)), false, 'centripetal'), N = o.sharp ? prof.length - 1 : (o.seg ?? prof.length * 4); for (let i = 0; i <= N; i++) { const q = o.sharp ? prof[i] : (() => { const p = cv.getPoint(i / N); return [Math.max(0, p.x), p.y]; })(); for (let k = 0; k < M; k++) { const a = k / M * TAU, R = q[0] * (o.lobe ? 1 + o.lobe[1] * K(a * o.lobe[0]) : 1); P.push(S(a) * R, q[1], K(a) * R * (o.oz ?? 1)); col.push(...(typeof o.c === 'function' ? o.c(i / N, a) : o.c)); } }
  for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const a = i * M + k, b = i * M + (k + 1) % M; ind.push(a, b, a + M, b, b + M, a + M); } const g = raw(P, ind, col, o); { const n = g.attributes.normal.array; let d = 0; for (let i = 0; i < P.length; i += 3) d += P[i] * n[i] + P[i + 2] * n[i + 2]; if (d < 0) flipG(g); } if (o.sharp) return g; return g;
}
export const ball = (p, r, c, o = {}) => solid(new THREE.SphereGeometry(1, o.w ?? 16, o.h ?? 12), { s: Array.isArray(r) ? r : [r, r, r], e: o.e, p, c, bone: o.bone, mat: o.mat ?? 0, em: o.em ?? 0, ol: o.ol ?? .7 });
export const ring = (p, R, r, c, o = {}) => solid(new THREE.TorusGeometry(R, r, o.m ?? 8, o.n ?? 28, o.arc ?? TAU), { s: o.s, e: o.e, p, c, bone: o.bone, mat: o.mat ?? 3, em: o.em ?? 0, ol: o.ol ?? .7 });
export const bx = (p, s, c, o = {}) => solid(new THREE.BoxGeometry(...s), { e: o.e, p, c, bone: o.bone, mat: o.mat ?? 0, em: o.em ?? 0, ol: o.ol ?? .7 });
export const cy = (p, r, h, c, o = {}) => solid(new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.n ?? 16, o.hs ?? 1), { s: o.s, e: o.e, p, c, bone: o.bone, mat: o.mat ?? 0, em: o.em ?? 0, ol: o.ol ?? .7 });
export function tassel(p, L, c, o = {}) { const g = []; const b = o.bone ?? 0; g.push(ball(p, [.009, .008, .009], C(o.cap || 'gold'), { bone: b, mat: 3 })); const k = clamp(L / .040, .55, 1.4), R = .0062 * k; g.push(lathe([[R * .7, 0], [R * 1.15, -L * .10], [R * .95, -L * .18], [R * 1.25, -L * .36], [R * 1.55, -L * .70], [R * 1.70, -L * .98], [0, -L * .96]], { sharp: 1, c: t => C2(c, o.c2 || c, t * t), bone: b, n: 24, lobe: [8, .16] })); place(g[1], [p[0], p[1] - .004, p[2]]); g.push(ring([p[0], p[1] - .004 - L * .17, p[2]], R * 1.05, R * .22, C(o.cap || 'gold'), { bone: b, e: [PI / 2, 0, 0], n: 14, m: 5, ol: .3 })); return mergeGeos(g); }
export function bell(p, r, o = {}) { const g = [solid(new THREE.SphereGeometry(r, 18, 14), { p, c: C('gold'), mat: 3, bone: o.bone, ol: .8 }), ring(p, r * 1.02, r * .13, C('gold'), { e: [PI / 2, 0, 0], bone: o.bone, n: 24, m: 6 }), bx([p[0], p[1] - r * .72, p[2]], [r * .28, r * .7, r * 1.95], C('dark'), { bone: o.bone, ol: 0 }), ball([p[0], p[1] - r * .42, p[2] + r * .82], r * .20, C('dark'), { bone: o.bone, ol: 0 })]; return mergeGeos(g); }
// 蝴蝶結的單一圈
export function bowLoop(a, dir, L, wd, th, o = {}) { const n = V(...(o.nrm || [0, 0, 1])), d = V(...dir).normalize(), up = V().crossVectors(n, d).normalize(), A = V(...a), sg = 40, W = 9, P = [], ind = [], col = []; const row = [];
  for (let i = 0; i <= sg; i++) { const t = i / sg, q = t * PI * 2, x = (1 - K(q)) * .5 * L, bulge = S(q) * th * (1 - .25 * t), w = wd * (.20 + .80 * Math.pow(S(PI * clamp(x / L * .62 + .04)), .8)); for (let k = 0; k <= W; k++) { const s = k / W * 2 - 1, fo = Math.sin(s * 7 + i * .1) * .0022 * (1 - x / L) * 2.2, p = A.clone().addScaledVector(d, x * (1 - .10 * s * s)).addScaledVector(n, bulge + fo + (o.lean || 0) * x).addScaledVector(up, s * w - (o.sag || 0) * x * x / L); P.push(p.x, p.y, p.z); col.push(...C2(o.c, o.c2 || o.c, smooth(.55, 1, 1 - Math.pow(x / L, .6)) * .85 + (Math.abs(s) > .86 && o.edge ? 0 : 0))); } }
  for (let i = 0; i < sg; i++) for (let k = 0; k < W; k++) { const p = i * (W + 1) + k, q = p + 1, r = p + W + 1, s = r + 1; ind.push(p, q, r, q, s, r); } const g = raw(P, ind, col, o), g2 = flipG(g.clone()); const N = g2.attributes.normal.array, Q = g2.attributes.position.array; for (let i = 0; i < N.length; i++) Q[i] += N[i] * .0022; void row; return mergeGeos([g, g2]); }

// ───── 髮束：主束加上分叉的側束，末端自然散開 ─────
let hid = 1; export const resetHair = () => { hid = 1; }, nextHair = () => hid++;
export function strand(pts, w, th, o = {}) { const g = lock(pts, w, th, { c0: C2(o.a || 'hair0', o.b || 'hair1', 0), c1: C2(o.a || 'hair0', o.b || 'hair1', 1), gp: o.gp || (t => Math.pow(t, 1.5)), seg: o.seg ?? 16, sides: o.sides ?? 10, center: o.cen, mat: 2, bone: o.bone, sphere: o.sphere ?? .5, twist: o.twist || 0, ol: o.ol ?? .8, id: hid++ }); if (o.skin) skinBy(g, o.skin); return g; }

// ───── 接觸陰影：每個頂點往外打光線，只算近距離遮蔽 ─────
export function bakeAO(geo, extra = [], o = {}) {
  const dist = o.dist ?? .10, rays = o.rays ?? 40, all = mergeGeos([geo, ...extra]), bg = new THREE.BufferGeometry(); bg.setAttribute('position', all.attributes.position); bg.setIndex(new THREE.BufferAttribute(Uint32Array.from(all.index.array), 1)); const bvh = new MeshBVH(bg, { maxLeafTris: 6 }), P = geo.attributes.position.array, N = geo.attributes.normal.array, n = P.length / 3, ao = new Uint8Array(n), dirs = []; for (let i = 0; i < rays; i++) { const z = Math.sqrt((i + .5) / rays), a = i * 2.39996, r = Math.sqrt(1 - z * z); dirs.push([r * K(a), r * S(a), z]); }
  const ray = new THREE.Ray(), t = V(), b = V(), m = V(); for (let i = 0; i < n; i++) { m.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).normalize(); t.set(Math.abs(m.y) < .9 ? 0 : 1, Math.abs(m.y) < .9 ? 1 : 0, 0).cross(m).normalize(); b.crossVectors(m, t); ray.origin.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).addScaledVector(m, o.bias ?? .0016); let s = 0; for (const d of dirs) { ray.direction.set(t.x * d[0] + b.x * d[1] + m.x * d[2], t.y * d[0] + b.y * d[1] + m.y * d[2], t.z * d[0] + b.z * d[1] + m.z * d[2]); const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, dist); if (h) s += 1 - Math.pow(h.distance / dist, 1.5); } ao[i] = Math.round(clamp(s / rays * (o.gain ?? 1)) * 255); }
  // 平滑一次，去除顆粒
  const I = geo.index.array, sum = new Float32Array(n), cnt = new Float32Array(n); for (let i = 0; i < I.length; i += 3) for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) { sum[I[i + a]] += ao[I[i + c]]; cnt[I[i + a]]++; } for (let i = 0; i < n; i++) if (cnt[i]) ao[i] = Math.round(ao[i] * .4 + sum[i] / cnt[i] * .6); return ao;
}
