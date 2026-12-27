// 以 SDF（有號距離場）雕塑角色與怪物，再用 Surface Nets 轉成網格。
// 所有模型都由這裡在載入時生成，沒有任何外部模型檔。
import * as THREE from 'three';
import { clamp, TAU } from './util.js';

const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3();
const lin = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const colCache = new Map();
export const C = hex => { if (Array.isArray(hex)) return hex; let c = colCache.get(hex); if (!c) colCache.set(hex, c = lin(hex)); return c; };

const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const smax = (a, b, k) => -smin(-a, -b, k);

function invXf(p, e) {
  _e.set(e ? e[0] : 0, e ? e[1] : 0, e ? e[2] : 0); _q.setFromEuler(_e); _m.makeRotationFromQuaternion(_q).setPosition(p[0], p[1], p[2]).invert();
  return _m.elements.slice();
}

export class Sculpt {
  constructor(k = .02) { this.k = k; this.prims = []; }
  _push(f, c, R, o) {
    const pr = { f, c, R, col: o.c === undefined ? 0xffffff : o.c, bone: o.bone ?? 0, k: o.k ?? this.k, sub: !!o.sub, em: o.em ?? 0, ol: o.ol ?? 1, mat: o.mat ?? 0 };
    this.prims.push(pr); return pr;
  }
  _mir(fn, o) { fn(o, 1); if (o.mir !== undefined && o.mir !== false) { const m = { ...o, bone: typeof o.mir === 'number' ? o.mir : o.bone }; fn(m, -1); } return this; }
  ell(p, r, o = {}) { // 橢球
    if (typeof r === 'number') r = [r, r, r];
    return this._mir((o, s) => {
      const e = o.e || [0, 0, 0], M = invXf([p[0] * s, p[1], p[2]], [e[0], e[1] * s, e[2] * s]), [rx, ry, rz] = r, mr = Math.min(rx, ry, rz);
      this._push((x, y, z) => {
        const X = M[0] * x + M[4] * y + M[8] * z + M[12], Y = M[1] * x + M[5] * y + M[9] * z + M[13], Z = M[2] * x + M[6] * y + M[10] * z + M[14];
        const a = X / rx, b = Y / ry, c = Z / rz, k0 = Math.sqrt(a * a + b * b + c * c);
        if (k0 < 1e-4) return -mr;
        const a2 = a / rx, b2 = b / ry, c2 = c / rz, k1 = Math.sqrt(a2 * a2 + b2 * b2 + c2 * c2);
        return k0 * (k0 - 1) / k1;
      }, [p[0] * s, p[1], p[2]], Math.max(rx, ry, rz), o);
    }, o);
  }
  cap(a, b, ra, rb, o = {}) { // 兩端半徑不同的膠囊
    if (rb === undefined || typeof rb === 'object') { o = rb || o; rb = ra; }
    return this._mir((o, s) => {
      const ax = a[0] * s, ay = a[1], az = a[2], bx = b[0] * s - ax, by = b[1] - ay, bz = b[2] - az, L2 = bx * bx + by * by + bz * bz || 1e-9;
      const fl = o.flat || 1; // flat < 1：沿 z 壓扁
      this._push((x, y, z) => {
        const px = x - ax, py = y - ay, pz = z - az, t = clamp((px * bx + py * by + pz * bz) / L2);
        const dx = px - bx * t, dy = py - by * t, dz = (pz - bz * t) / fl;
        return (Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t)) * Math.min(1, fl);
      }, [ax + bx / 2, ay + by / 2, az + bz / 2], Math.sqrt(L2) / 2 + Math.max(ra, rb), o);
    }, o);
  }
  box(p, h, r = .01, o = {}) { // 圓角方塊；o.taper：頂端縮放
    return this._mir((o, s) => {
      const e = o.e || [0, 0, 0], M = invXf([p[0] * s, p[1], p[2]], [e[0], e[1] * s, e[2] * s]), tp = o.taper ?? 1;
      this._push((x, y, z) => {
        const X = M[0] * x + M[4] * y + M[8] * z + M[12], Y = M[1] * x + M[5] * y + M[9] * z + M[13], Z = M[2] * x + M[6] * y + M[10] * z + M[14];
        const sc = tp === 1 ? 1 : 1 + (tp - 1) * clamp(Y / h[1] * .5 + .5);
        const qx = Math.abs(X) - h[0] * sc + r, qy = Math.abs(Y) - h[1] + r, qz = Math.abs(Z) - h[2] * sc + r;
        const mx = Math.max(qx, 0), my = Math.max(qy, 0), mz = Math.max(qz, 0);
        return Math.sqrt(mx * mx + my * my + mz * mz) + Math.min(Math.max(qx, qy, qz), 0) - r;
      }, [p[0] * s, p[1], p[2]], Math.sqrt(h[0] * h[0] * Math.max(1, tp * tp) + h[1] * h[1] + h[2] * h[2] * Math.max(1, tp * tp)), o);
    }, o);
  }
  cyl(p, r, hh, o = {}) { // 圓柱（y 軸），rr 圓角，r2 頂半徑
    return this._mir((o, s) => {
      const e = o.e || [0, 0, 0], M = invXf([p[0] * s, p[1], p[2]], [e[0], e[1] * s, e[2] * s]), rr = o.rr ?? .01, r2 = o.r2 ?? r;
      this._push((x, y, z) => {
        const X = M[0] * x + M[4] * y + M[8] * z + M[12], Y = M[1] * x + M[5] * y + M[9] * z + M[13], Z = M[2] * x + M[6] * y + M[10] * z + M[14];
        const R = r + (r2 - r) * clamp(Y / hh * .5 + .5), qx = Math.sqrt(X * X + Z * Z) - R + rr, qy = Math.abs(Y) - hh + rr, mx = Math.max(qx, 0), my = Math.max(qy, 0);
        return Math.sqrt(mx * mx + my * my) + Math.min(Math.max(qx, qy), 0) - rr;
      }, [p[0] * s, p[1], p[2]], Math.hypot(Math.max(r, r2), hh), o);
    }, o);
  }
  tor(p, R, r, o = {}) { // 圓環（躺在 xz 平面）
    return this._mir((o, s) => {
      const e = o.e || [0, 0, 0], M = invXf([p[0] * s, p[1], p[2]], [e[0], e[1] * s, e[2] * s]);
      this._push((x, y, z) => {
        const X = M[0] * x + M[4] * y + M[8] * z + M[12], Y = M[1] * x + M[5] * y + M[9] * z + M[13], Z = M[2] * x + M[6] * y + M[10] * z + M[14];
        const q = Math.sqrt(X * X + Z * Z) - R; return Math.sqrt(q * q + Y * Y) - r;
      }, [p[0] * s, p[1], p[2]], R + r, o);
    }, o);
  }
  chain(pts, rs, o = {}) { // 連續膠囊，做角、尾巴、腿
    for (let i = 0; i < pts.length - 1; i++) this.cap(pts[i], pts[i + 1], rs[i], rs[i + 1], { ...o, bone: Array.isArray(o.bones) ? o.bones[i] : o.bone, mir: Array.isArray(o.mirs) ? o.mirs[i] : o.mir, c: Array.isArray(o.cs) ? o.cs[i] : o.c });
    return this;
  }
  fn(f, c, R, o = {}) { this._push(f, c, R, o); return this; }

  eval(x, y, z, P = this.prims) {
    let d = 1e3;
    for (let i = 0; i < P.length; i++) { const p = P[i], di = p.f(x, y, z); d = p.sub ? smax(d, -di, p.k) : (i === 0 ? di : smin(d, di, p.k)); }
    return d;
  }

  // 轉網格；h 為格子大小
  mesh(h, opt = {}) {
    h *= Sculpt.q || 1;
    const P = this.prims, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const p of P) if (!p.sub) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p.c[a] - p.R); hi[a] = Math.max(hi[a], p.c[a] + p.R); }
    for (let a = 0; a < 3; a++) { lo[a] -= h * 2.5; hi[a] += h * 2.5; }
    const n = [0, 1, 2].map(a => Math.ceil((hi[a] - lo[a]) / h) + 1), [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz), B = 4;
    const sx = 1, sy = nx, sz = nx * ny, lim = h * B * .87 * 1.5 + h * 1.5, bnx = Math.ceil(nx / B), bny = Math.ceil(ny / B), acts = new Map(), reach = h * B * .87 * 1.7 + h * 2;
    for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
      // 只保留可能影響此區塊的元件，加速求值
      const cx = lo[0] + (i + (B - 1) / 2) * h, cy = lo[1] + (j + (B - 1) / 2) * h, cz = lo[2] + (k + (B - 1) / 2) * h, d0 = this.eval(cx, cy, cz), full = Math.abs(d0) < lim; let act = null; if (full) { act = P.filter(p => p.f(cx, cy, cz) < reach + p.k * 1.6); acts.set(i / B + bnx * (j / B + bny * (k / B)), act); }
      for (let c = k; c < Math.min(k + B, nz); c++) for (let b = j; b < Math.min(j + B, ny); b++) for (let a = i; a < Math.min(i + B, nx); a++)
        F[a + b * sy + c * sz] = full ? this.eval(lo[0] + a * h, lo[1] + b * h, lo[2] + c * h, act) : d0;
    }
    const idx = new Int32Array(nx * ny * nz).fill(-1), pos = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const co = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz], v = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const o = i + j * sy + k * sz; let m = 0;
      for (let c = 0; c < 8; c++) { v[c] = F[o + co[c]]; if (v[c] < 0) m |= 1 << c; }
      if (m === 0 || m === 255) continue;
      let x = 0, y = 0, z = 0, c = 0;
      for (const [a, b] of E) { if ((v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; c++; }
      idx[o] = pos.length / 3; pos.push(lo[0] + (i + x / c) * h, lo[1] + (j + y / c) * h, lo[2] + (k + z / c) * h);
    }
    const ind = [], quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; f ? ind.push(a, b, c, a, c, d) : ind.push(a, c, b, a, d, c); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = i + j * sy + k * sz, s = F[o] < 0;
      if (s !== F[o + sx] < 0) quad(idx[o - sy - sz], idx[o - sz], idx[o], idx[o - sy], s);
      if (s !== F[o + sy] < 0) quad(idx[o - sx - sz], idx[o - sx], idx[o], idx[o - sz], s);
      if (s !== F[o + sz] < 0) quad(idx[o - sx - sy], idx[o - sy], idx[o], idx[o - sx], s);
    }
    // 投影回表面並計算法線、顏色、骨骼權重
    const nv = pos.length / 3, nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), si = new Float32Array(nv * 4), sw = new Float32Array(nv * 4), fx = new Float32Array(nv * 4), eps = h * .35;
    const bw = opt.boneBlend ?? h * 1.6;
    for (let i = 0; i < nv; i++) {
      let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], gx, gy, gz; const A = acts.get(Math.floor((x - lo[0]) / h / B) + bnx * (Math.floor((y - lo[1]) / h / B) + bny * Math.floor((z - lo[2]) / h / B))) || P;
      for (let it = 0; it < 2; it++) {
        const d = this.eval(x, y, z, A);
        gx = this.eval(x + eps, y, z, A) - this.eval(x - eps, y, z, A); gy = this.eval(x, y + eps, z, A) - this.eval(x, y - eps, z, A); gz = this.eval(x, y, z + eps, A) - this.eval(x, y, z - eps, A);
        const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= l; gy /= l; gz /= l;
        if (it === 0) { const s = clamp(d, -h * .6, h * .6); x -= gx * s; y -= gy * s; z -= gz * s; }
      }
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; nor[i * 3] = gx; nor[i * 3 + 1] = gy; nor[i * 3 + 2] = gz;
      let best = null, bd = 1e9; const bones = new Map();
      for (const p of A) { if (p.sub) continue; const d = p.f(x, y, z); if (d < bd) { bd = d; best = p; } const w = d; if (!bones.has(p.bone) || bones.get(p.bone) > w) bones.set(p.bone, w); }
      if (!best) best = P[0]; let cc = best.col; if (typeof cc === 'function') cc = cc(x, y, z, gx, gy, gz); cc = C(cc); col[i * 3] = cc[0]; col[i * 3 + 1] = cc[1]; col[i * 3 + 2] = cc[2];
      const arr = [...bones].map(([b, d]) => [b, Math.exp(-(d - bd) / bw)]).sort((a, b) => b[1] - a[1]).slice(0, 4); let s = 0; for (const a of arr) s += a[1];
      for (let q = 0; q < arr.length; q++) { si[i * 4 + q] = arr[q][0]; sw[i * 4 + q] = arr[q][1] / s; }
      fx[i * 4] = best.mat; fx[i * 4 + 1] = best.em; fx[i * 4 + 2] = best.ol; fx[i * 4 + 3] = 0;
    }
    return makeGeo(pos, nor, col, si, sw, fx, ind);
  }
}

export function makeGeo(pos, nor, col, si, sw, fx, ind) {
  const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.BufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), n);
  g.setAttribute('position', F(pos, 3)); g.setAttribute('normal', F(nor, 3)); g.setAttribute('color', F(col, 3)); g.setAttribute('skinIndex', F(si, 4)); g.setAttribute('skinWeight', F(sw, 4)); g.setAttribute('aFx', F(fx, 4));
  g.setIndex(ind); return g;
}

// 合併多個同格式的幾何體
export function mergeGeos(list) {
  list = list.filter(Boolean); const names = ['position', 'normal', 'color', 'skinIndex', 'skinWeight', 'aFx'], sz = [3, 3, 3, 4, 4, 4]; let n = 0, ni = 0;
  for (const g of list) { n += g.attributes.position.count; ni += g.index.count; }
  const g = new THREE.BufferGeometry(), out = names.map((_, i) => new Float32Array(n * sz[i])), ind = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let o = 0, oi = 0;
  for (const s of list) { names.forEach((nm, i) => out[i].set(s.attributes[nm].array, o * sz[i])); const a = s.index.array; for (let i = 0; i < a.length; i++) ind[oi + i] = a[i] + o; o += s.attributes.position.count; oi += a.length; }
  names.forEach((nm, i) => g.setAttribute(nm, new THREE.BufferAttribute(out[i], sz[i]))); g.setIndex(new THREE.BufferAttribute(ind, 1)); return g;
}

// 把 three 內建幾何體轉成同一格式
export function solid(geo, o = {}) {
  geo = geo.index ? geo : geo; const n = geo.attributes.position.count, c = o.c === undefined ? 0xffffff : o.c;
  if (o.s) geo.scale(...(Array.isArray(o.s) ? o.s : [o.s, o.s, o.s]));
  if (o.e) { _e.set(...o.e); _m.makeRotationFromEuler(_e); geo.applyMatrix4(_m); }
  if (o.p) geo.translate(...o.p);
  const col = new Float32Array(n * 3), si = new Float32Array(n * 4), sw = new Float32Array(n * 4), fx = new Float32Array(n * 4), P = geo.attributes.position.array, N = geo.attributes.normal.array;
  for (let i = 0; i < n; i++) {
    const cc = C(typeof c === 'function' ? c(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) : c); col[i * 3] = cc[0]; col[i * 3 + 1] = cc[1]; col[i * 3 + 2] = cc[2];
    si[i * 4] = o.bone ?? 0; sw[i * 4] = 1; fx[i * 4] = o.mat ?? 0; fx[i * 4 + 1] = o.em ?? 0; fx[i * 4 + 2] = o.ol ?? 1; fx[i * 4 + 3] = o.ex ?? 0;
  }
  let ind = geo.index ? Array.from(geo.index.array) : Array.from({ length: n }, (_, i) => i);
  return makeGeo(new Float32Array(P), new Float32Array(N), col, si, sw, fx, ind);
}

// 參數曲面：f(u,v) -> [x,y,z]；常用於布料、旗幟、花瓣
export function surf(nu, nv, f, o = {}) {
  const pos = [], ind = [], n = (nu + 1) * (nv + 1);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; ind.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(ind); g.computeVertexNormals();
  if (o.close) { // 首尾相接的法線平滑
    const N = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu; _v.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, _v.x, _v.y, _v.z); N.setXYZ(b, _v.x, _v.y, _v.z); }
  }
  const s = solid(g, { ...o, c: 0xffffff });
  if (o.c !== undefined || o.cuv) { const col = s.attributes.color.array; for (let j = 0, i = 0; j <= nv; j++) for (let k = 0; k <= nu; k++, i++) { const cc = C(o.cuv ? o.cuv(k / nu, j / nv) : o.c); col[i * 3] = cc[0]; col[i * 3 + 1] = cc[1]; col[i * 3 + 2] = cc[2]; } }
  if (o.boneuv) { const si = s.attributes.skinIndex.array, sw = s.attributes.skinWeight.array; for (let j = 0, i = 0; j <= nv; j++) for (let k = 0; k <= nu; k++, i++) { const b = o.boneuv(k / nu, j / nv); for (let q = 0; q < 4; q++) { si[i * 4 + q] = b[q * 2] ?? 0; sw[i * 4 + q] = b[q * 2 + 1] ?? 0; } } }
  return s;
}

// 沿曲線掃掠的髮束：pts 控制點，w(t) 寬、th(t) 厚；out 為外側方向參考
export function lock(pts, w, th, o = {}) {
  const cv = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'), N = o.seg ?? 10, M = o.sides ?? 6, pos = [], ind = [], uv = [];
  const c0 = new THREE.Vector3(...(o.center || [0, 0, 0])), T = new THREE.Vector3(), O = new THREE.Vector3(), S = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    const t = i / N; cv.getPoint(t, p); cv.getTangent(t, T); O.copy(p).sub(c0).normalize(); S.crossVectors(T, O).normalize(); O.crossVectors(S, T).normalize();
    const tw = (o.twist || 0) * t, ct = Math.cos(tw), st = Math.sin(tw), W = w(t), H = th(t);
    for (let k = 0; k < M; k++) { const a = k / M * TAU, cx = Math.cos(a) * W, cy = Math.sin(a) * H * (Math.sin(a) > 0 ? 1 : .55), X = cx * ct - cy * st, Y = cx * st + cy * ct; pos.push(p.x + S.x * X + O.x * Y, p.y + S.y * X + O.y * Y, p.z + S.z * X + O.z * Y); uv.push(t); }
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const a = i * M + k, b = i * M + (k + 1) % M, c = a + M, d = b + M; ind.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(ind); g.computeVertexNormals();
  const s = solid(g, o), col = s.attributes.color.array, fx = s.attributes.aFx.array;
  { const u = s.userData.uv = new Float32Array(uv.length * 2), id = o.id || 0; for (let i = 0; i < uv.length; i++) { u[i * 2] = id + .5 + .48 * Math.cos((i % M) / M * TAU); u[i * 2 + 1] = uv[i]; } }
  const a = C(o.c0 ?? o.c), b = C(o.c1 ?? o.c0 ?? o.c);
  for (let i = 0; i < uv.length; i++) { const t = o.gp ? o.gp(uv[i]) : uv[i]; for (let q = 0; q < 3; q++) col[i * 3 + q] = a[q] + (b[q] - a[q]) * t; fx[i * 4 + 3] = o.sway === undefined ? uv[i] : uv[i] * o.sway; }
  if (o.sphere) { // 法線往球面靠，賽璐璐陰影才會乾淨
    const NN = s.attributes.normal.array, PP = s.attributes.position.array; for (let i = 0; i < uv.length; i++) { p.set(PP[i * 3], PP[i * 3 + 1], PP[i * 3 + 2]).sub(c0).normalize(); S.set(NN[i * 3], NN[i * 3 + 1], NN[i * 3 + 2]).lerp(p, o.sphere).normalize(); NN[i * 3] = S.x; NN[i * 3 + 1] = S.y; NN[i * 3 + 2] = S.z; }
  }
  return s;
}
