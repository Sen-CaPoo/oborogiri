// 柔性部件：羽織、裙襬、馬尾、飄帶。用彈簧節點模擬，再細分成平滑網格。
import * as THREE from 'three';
import { C, makeGeo } from './sdf.js';
import { TAU, clamp, perlinTile } from './util.js';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
const cr = t => { const t2 = t * t, t3 = t2 * t; return [-.5 * t3 + t2 - .5 * t, 1.5 * t3 - 2.5 * t2 + 1, -1.5 * t3 + 2 * t2 + .5 * t, .5 * t3 - .5 * t2]; };

const _w = new THREE.Vector3();
const at = (it, M, mats, i, T) => { const a = i * 3, m = it.mx; if (it.sb) { T.set(0, 0, 0); for (let k = 0; k < 3; k++) { const w = it.sw[a + k]; if (w > 0) { _w.fromArray(it.R, a).applyMatrix4(mats[it.sb[a + k]]); T.addScaledVector(_w, w); } } return T; } T.fromArray(it.R, a).applyMatrix4(M); if (m && m[i] > 0) { _w.fromArray(it.R, a).applyMatrix4(mats[it.o.bone2]); T.lerp(_w, m[i]); } return T; };

export class SoftSet {
  constructor() { this.items = []; this.nv = 0; this.pos = []; this.nor = []; this.col = []; this.fx = []; this.uv = []; this.ind = []; this.colliders = []; }

  // 布面：cols×rows 節點；rest(u,v) 為骨骼綁定空間座標
  sheet(o) {
    const { cols, rows, rest, bone, closed } = o, n = cols * rows, it = { kind: 0, o, cols, rows, n, bone, R: new Float32Array(n * 3), P: new Float32Array(n * 3), V: new Float32Array(n * 3), L: new Float32Array(n), k: new Float32Array(rows) };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const p = rest(closed ? i / cols : i / (cols - 1), j / (rows - 1)), a = (j * cols + i) * 3; it.R[a] = p[0]; it.R[a + 1] = p[1]; it.R[a + 2] = p[2]; if (j) it.L[j * cols + i] = Math.hypot(p[0] - it.R[a - cols * 3], p[1] - it.R[a - cols * 3 + 1], p[2] - it.R[a - cols * 3 + 2]); }
    for (let j = 0; j < rows; j++) it.k[j] = j === 0 ? 0 : (o.stiff ?? 70) * Math.pow(1 - j / rows, o.sp ?? 1.1) + (o.k0 ?? 14);
    if (o.skin) { it.sb = new Uint8Array(n * 3); it.sw = new Float32Array(n * 3); for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) o.skin(closed ? i / cols : i / (cols - 1), j / (rows - 1)).forEach((q, k) => { it.sb[(j * cols + i) * 3 + k] = q[0]; it.sw[(j * cols + i) * 3 + k] = q[1]; }); }
    if (o.ks || o.mix) { if (o.ks) it.ks = new Float32Array(n); if (o.mix) it.mx = new Float32Array(n); for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const u = closed ? i / cols : i / (cols - 1), v = j / (rows - 1); if (o.ks) it.ks[j * cols + i] = o.ks(u, v); if (o.mix) it.mx[j * cols + i] = o.mix(u, v); } }
    const du = o.du ?? (cols * 3), dv = o.dv ?? (rows * 3), W = du + 1, H = dv + 1; it.du = du; it.dv = dv; it.W = W; it.H = H; it.idx = new Uint16Array(W * H * 16); it.w = new Float32Array(W * H * 16); it.pl = new Float32Array(W * H); it.v0 = this.nv; it.th = o.th ?? .008;
    for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) {
      const fu = a / du * (closed ? cols : cols - 1), fv = b / dv * (rows - 1), iu = Math.min(Math.floor(fu), closed ? cols : cols - 2), iv = Math.min(Math.floor(fv), rows - 2), wu = cr(fu - iu), wv = cr(fv - iv), q = (b * W + a) * 16;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { let cx = iu + x - 1, cy = clamp(iv + y - 1, 0, rows - 1); cx = closed ? ((cx % cols) + cols) % cols : clamp(cx, 0, cols - 1); it.idx[q + y * 4 + x] = cy * cols + cx; it.w[q + y * 4 + x] = wu[x] * wv[y]; }
      it.pl[b * W + a] = o.pleat ? o.pleat(a / du, b / dv) : 0;
    }
    for (let s = 0; s < 2; s++) for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) {
      const u = a / du, v = b / dv; this.pos.push(0, 0, 0); this.nor.push(0, 1, 0); const c = C(o.tint || 0xffffff); this.col.push(...c); this.fx.push(8, 0, 1, 0);
      const r = s ? o.uvIn : o.uvOut, p = o.rot ? v : u, q = o.rot ? u : v; this.uv.push(r[0] + (r[2] - r[0]) * p, 1 - (r[1] + (r[3] - r[1]) * q));
    }
    const A = it.v0, B = A + W * H;
    for (let b = 0; b < dv; b++) for (let a = 0; a < du; a++) { const p = b * W + a, q = p + 1, r = p + W, s = r + 1; this.ind.push(A + p, A + r, A + q, A + q, A + r, A + s, B + p, B + q, B + r, B + q, B + s, B + r); }
    for (let a = 0; a < du; a++) { const p = dv * W + a, q = p + 1; this.ind.push(A + p, B + p, A + q, A + q, B + p, B + q); }
    if (!closed) for (let b = 0; b < dv; b++) { let p = b * W, q = p + W; this.ind.push(A + p, B + p, A + q, B + p, B + q, A + q); p += du; q += du; this.ind.push(A + p, A + q, B + p, B + p, A + q, B + q); }
    this.nv += W * H * 2; this.items.push(it); return it;
  }

  // 髮束／飄帶：pts 為骨骼綁定空間的節點
  rope(o) {
    const { pts, bone } = o, n = pts.length, it = { kind: 1, o, n, cols: 1, rows: n, bone, R: new Float32Array(pts.flat()), P: new Float32Array(n * 3), V: new Float32Array(n * 3), L: new Float32Array(n), k: new Float32Array(n), v0: this.nv, ref: new THREE.Vector3(...(o.ref || [0, 0, -1])) };
    for (let j = 1; j < n; j++) { it.L[j] = Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1], pts[j][2] - pts[j - 1][2]); it.k[j] = (o.stiff ?? 60) * Math.pow(1 - j / n, 1.2) + (o.k0 ?? 8); }
    const S = o.seg ?? (n * 2 + 2), M = o.sides ?? 6; it.S = S; it.M = M; const c0 = C(o.c0), c1 = C(o.c1 ?? o.c0); it.W = new Float32Array(S + 1); it.T = new Float32Array(S + 1); it.cs = o.flat ? [[1, 0], [.94, 1], [-.94, 1], [-1, 0], [-.94, -1], [.94, -1]] : Array.from({ length: M }, (_, k) => [Math.cos(k / M * TAU), Math.sin(k / M * TAU)]); // flat：緞帶，兩面平坦
    for (let i = 0; i <= S; i++) { const t = i / S; it.W[i] = o.w(t); it.T[i] = o.th ? o.th(t) : it.W[i] * .5; for (let k = 0; k < M; k++) { this.pos.push(0, 0, 0); this.nor.push(0, 1, 0); const g = o.gp ? o.gp(t) : t; this.col.push(c0[0] + (c1[0] - c0[0]) * g, c0[1] + (c1[1] - c0[1]) * g, c0[2] + (c1[2] - c0[2]) * g); this.fx.push(o.mat ?? 2, o.em ?? 0, .9, 0); this.uv.push((o.id || 0) + .5 + .48 * it.cs[k][0], t); } }
    const A = it.v0; for (let i = 0; i < S; i++) for (let k = 0; k < M; k++) { const a = A + i * M + k, b = A + i * M + (k + 1) % M; this.ind.push(a, a + M, b, b, a + M, b + M); }
    this.nv += (S + 1) * M; this.items.push(it); return it;
  }

  build() {
    const n = this.nv, z = new Float32Array(n * 4); this.geo = makeGeo(this.pos, this.nor, this.col, z, z.slice(), this.fx, this.ind); this.geo.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    this.ap = this.geo.attributes.position; this.an = this.geo.attributes.normal; this.ap.setUsage(THREE.DynamicDrawUsage); this.an.setUsage(THREE.DynamicDrawUsage); this.fresh = true; return this.geo;
  }

  // 換裝時重新上色
  tint(pal) { const c = this.geo.attributes.color; for (const it of this.items) if (it.kind === 1 && it.o.slot) { const a = C(pal[it.o.slot[0]]), b = C(pal[it.o.slot[1]]), { S, M, v0 } = it; for (let i = 0; i <= S; i++) { const g = it.o.gp ? it.o.gp(i / S) : i / S; for (let k = 0; k < M; k++) c.setXYZ(v0 + i * M + k, a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g, a[2] + (b[2] - a[2]) * g); } } c.needsUpdate = true; }
  // 倍速或低幀率時，update 每格最多算 .04 秒；多出的位移先整組平移，飄動幅度才會一致
  shift(dx, dz) { for (const { P, n } of this.items) for (let i = 0; i < n; i++) { P[i * 3] += dx; P[i * 3 + 2] += dz; } }
  // mats: 每根骨骼「綁定→世界」矩陣；wind 世界風速；colliders：[ax,ay,az,bx,by,bz,r]
  update(dt, mats, wind, time, colliders, scale = 1) {
    dt = Math.max(1e-4, Math.min(dt, .04)); const sub = dt > .02 ? 2 : 1, h = dt / sub, T = _v;
    for (const it of this.items) {
      const M = mats[it.bone], { R, P, V, L, k, cols, n } = it, drag = it.o.drag ?? 4.2, grav = (it.o.grav ?? 3) * scale, ws = it.o.wind ?? 1, sc = scale, ex = (it.o.pad ?? 0) * scale;
      if (this.fresh) for (let i = 0; i < n; i++) { at(it, M, mats, i, T).toArray(P, i * 3); V[i * 3] = V[i * 3 + 1] = V[i * 3 + 2] = 0; }
      for (let s = 0; s < sub; s++) for (let i = 0; i < n; i++) {
        const a = i * 3, j = (i / cols) | 0; at(it, M, mats, i, T);
        if (j === 0) { P[a] = T.x; P[a + 1] = T.y; P[a + 2] = T.z; continue; }
        const kk = k[j] * (it.ks ? it.ks[i] : 1), nz = Math.sin(time * 5.2 + j * .95 + i * .7 + it.v0) * .5 + Math.sin(time * 2.1 + j * .5 + i * 1.9) * .5, wx = wind.x * ws * (1 + nz * .7), wy = wind.y * ws * (it.o.wy ?? 1) + nz * .5 * ws * wind.w, wz = wind.z * ws * (1 + nz * .7);
        V[a] += ((T.x - P[a]) * kk + (wx - V[a]) * drag) * h; V[a + 1] += ((T.y - P[a + 1]) * kk + (wy - V[a + 1]) * drag - grav) * h; V[a + 2] += ((T.z - P[a + 2]) * kk + (wz - V[a + 2]) * drag) * h;
        const ox = P[a], oy = P[a + 1], oz = P[a + 2]; let x = ox + V[a] * h, y = oy + V[a + 1] * h, z = oz + V[a + 2] * h;
        if (it.o.collide && colliders) for (const c of it.o.only ? it.o.only.map(q => colliders[q]) : colliders) { const bx = c[3] - c[0], by = c[4] - c[1], bz = c[5] - c[2], t = clamp(((x - c[0]) * bx + (y - c[1]) * by + (z - c[2]) * bz) / (bx * bx + by * by + bz * bz + 1e-9)), dx = x - c[0] - bx * t, dy = y - c[1] - by * t, dz = z - c[2] - bz * t, d = Math.sqrt(dx * dx + dy * dy + dz * dz); const cr = c[6] + ex; if (d < cr && d > 1e-5) { const f = cr / d; x = c[0] + bx * t + dx * f; y = c[1] + by * t + dy * f; z = c[2] + bz * t + dz * f; } }
        const p = a - cols * 3, dx = x - P[p], dy = y - P[p + 1], dz = z - P[p + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5, f = L[i] * sc / d; x = P[p] + dx * f; y = P[p + 1] + dy * f; z = P[p + 2] + dz * f; if (y < .03) y = .03;
        P[a] = x; P[a + 1] = y; P[a + 2] = z; const iv = 1 / h; V[a] = V[a] * .35 + (x - ox) * iv * .65; V[a + 1] = V[a + 1] * .35 + (y - oy) * iv * .65; V[a + 2] = V[a + 2] * .35 + (z - oz) * iv * .65;
        const vv = V[a] * V[a] + V[a + 1] * V[a + 1] + V[a + 2] * V[a + 2]; if (vv > 900) { const g = 30 / Math.sqrt(vv); V[a] *= g; V[a + 1] *= g; V[a + 2] *= g; }
      }
      it.kind === 0 ? this._sheet(it, scale) : this._rope(it, M, scale);
    }
    this.fresh = false; this.ap.needsUpdate = this.an.needsUpdate = true;
  }
  _sheet(it, sc) {
    const { P, idx, w, W, H, v0, pl } = it, X = this.ap.array, Nn = this.an.array, n = W * H, A = v0 * 3, B = (v0 + n) * 3;
    for (let i = 0; i < n; i++) { let x = 0, y = 0, z = 0; const q = i * 16; for (let k = 0; k < 16; k++) { const g = w[q + k]; if (g === 0) continue; const e = idx[q + k] * 3; x += P[e] * g; y += P[e + 1] * g; z += P[e + 2] * g; } X[A + i * 3] = x; X[A + i * 3 + 1] = y; X[A + i * 3 + 2] = z; }
    for (let ps = 0; ps < 2; ps++) {
      for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) {
        const i = b * W + a, l = (a > 0 ? i - 1 : it.o.closed ? i + W - 2 : i) * 3 + A, r = (a < W - 1 ? i + 1 : it.o.closed ? i - W + 2 : i) * 3 + A, u = (b > 0 ? i - W : i) * 3 + A, d = (b < H - 1 ? i + W : i) * 3 + A;
        const ax = X[r] - X[l], ay = X[r + 1] - X[l + 1], az = X[r + 2] - X[l + 2], bx = X[d] - X[u], by = X[d + 1] - X[u + 1], bz = X[d + 2] - X[u + 2]; let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax; const m = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
        Nn[A + i * 3] = nx * m; Nn[A + i * 3 + 1] = ny * m; Nn[A + i * 3 + 2] = nz * m;
      }
      if (ps === 0) { if (!it.o.pleat) break; for (let i = 0; i < n; i++) { const g = pl[i] * sc, a = A + i * 3; X[a] += Nn[a] * g; X[a + 1] += Nn[a + 1] * g; X[a + 2] += Nn[a + 2] * g; } }
    }
    const th = it.th * sc; for (let i = 0; i < n * 3; i++) { Nn[B + i] = -Nn[A + i]; X[B + i] = X[A + i] - Nn[A + i] * th; }
  }
  _rope(it, M, sc) {
    const { P, n, S, M: K, v0, W, T, cs } = it, X = this.ap.array, Nn = this.an.array; _q.setFromRotationMatrix(M); _v.copy(it.ref).applyQuaternion(_q); const rx = _v.x, ry = _v.y, rz = _v.z;
    for (let i = 0; i <= S; i++) {
      const f = i / S * (n - 1), k = Math.min(f | 0, n - 2), g = cr(f - k), i0 = Math.max(k - 1, 0) * 3, i1 = k * 3, i2 = (k + 1) * 3, i3 = Math.min(k + 2, n - 1) * 3;
      const x = P[i0] * g[0] + P[i1] * g[1] + P[i2] * g[2] + P[i3] * g[3], y = P[i0 + 1] * g[0] + P[i1 + 1] * g[1] + P[i2 + 1] * g[2] + P[i3 + 1] * g[3], z = P[i0 + 2] * g[0] + P[i1 + 2] * g[1] + P[i2 + 2] * g[2] + P[i3 + 2] * g[3];
      const t = f - k; let tx = (P[i2] - P[i0]) * (1 - t) + (P[i3] - P[i1]) * t, ty = (P[i2 + 1] - P[i0 + 1]) * (1 - t) + (P[i3 + 1] - P[i1 + 1]) * t, tz = (P[i2 + 2] - P[i0 + 2]) * (1 - t) + (P[i3 + 2] - P[i1 + 2]) * t; let m = 1 / (Math.sqrt(tx * tx + ty * ty + tz * tz) || 1); tx *= m; ty *= m; tz *= m;
      let sx = ty * rz - tz * ry, sy = tz * rx - tx * rz, sz = tx * ry - ty * rx; m = Math.sqrt(sx * sx + sy * sy + sz * sz); if (m < .05) { sx = 1; sy = 0; sz = 0; m = 1; } sx /= m; sy /= m; sz /= m; const ox = sy * tz - sz * ty, oy = sz * tx - sx * tz, oz = sx * ty - sy * tx, w = W[i] * sc, h = T[i] * sc;
      for (let q = 0; q < K; q++) { const c = cs[q], a = (v0 + i * K + q) * 3, u = c[0] * w, v = c[1] * h; X[a] = x + sx * u + ox * v; X[a + 1] = y + sy * u + oy * v; X[a + 2] = z + sz * u + oz * v; const nu = c[0] * h, nv = c[1] * w, l = 1 / (Math.hypot(nu, nv) || 1); Nn[a] = (sx * nu + ox * nv) * l; Nn[a + 1] = (sy * nu + oy * nv) * l; Nn[a + 2] = (sz * nu + oz * nv) * l; }
    }
  }
}
