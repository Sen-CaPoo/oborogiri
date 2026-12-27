// 讀取預先烘焙的模型：解壓縮、還原量化，換上色票
import * as THREE from 'three';
import { C } from './sdf.js';

const cache = new Map();
async function unzip(b64) { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); const r = new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('gzip'))); return new Uint8Array(await r.arrayBuffer()); }
export async function loadModel(name) { // 只下載一次；失敗時重試一次
  if (cache.has(name)) return cache.get(name); const get = async () => { const r = await fetch(`model/${name}.json`); if (!r.ok) throw new Error(`模型 ${name} 載入失敗（${r.status}）`); return r.json(); };
  const p = (async () => { let j; try { j = await get(); } catch { j = await get(); } const m = decode(j, await unzip(j.d)); m.slots = j.slots; m.ropes = j.ropes || []; m.meta = j.meta; return m; })(); cache.set(name, p); p.catch(() => cache.delete(name)); return p;
}
function decode(j, B) {
  const n = j.n; let o = 0; const planes = k => { const out = new Uint16Array(n * k); for (let c = 0; c < k; c++) { let p = 0; for (let i = 0; i < n; i++) { const z = B[o + i] << 8 | B[o + n + i]; p = p + ((z >> 1) ^ -(z & 1)) & 65535; out[i * k + c] = p; } o += n * 2; } return out; }, bytes = k => { const out = new Uint8Array(n * k); for (let c = 0; c < k; c++) { let p = 0; for (let i = 0; i < n; i++) out[i * k + c] = p = p + B[o + i] & 255; o += n; } return out; };
  const qp = planes(3), qn = planes(2), col = bytes(3), fx = bytes(4), si = bytes(3), sw = bytes(3), ao = bytes(1), qu = j.uv ? planes(2) : null, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), F = new Float32Array(n * 4), SI = new Uint8Array(n * 4), SW = new Uint8Array(n * 4), uv = qu ? new Float32Array(n * 2) : null;
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { pos[i * 3 + c] = j.lo[c] + qp[i * 3 + c] * j.sc[c]; SI[i * 4 + c] = si[i * 3 + c]; SW[i * 4 + c] = sw[i * 3 + c]; } let x = qn[i * 2] / 2047.5 - 1, y = qn[i * 2 + 1] / 2047.5 - 1, z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const t = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = t; } const l = Math.hypot(x, y, z) || 1; nor[i * 3] = x / l; nor[i * 3 + 1] = y / l; nor[i * 3 + 2] = z / l; F[i * 4] = fx[i * 4]; F[i * 4 + 1] = fx[i * 4 + 1] / 255 * 3; F[i * 4 + 2] = fx[i * 4 + 2] / 255 * 2; F[i * 4 + 3] = fx[i * 4 + 3] / 127 - 1; if (uv) { uv[i * 2] = fx[i * 4] === 2 ? qu[i * 2] / 128 : qu[i * 2] / 65535; uv[i * 2 + 1] = qu[i * 2 + 1] / 65535; } }
  const lods = j.lods.map(([cnt]) => { const I = n > 65535 ? new Uint32Array(cnt) : new Uint16Array(cnt); let p = 0; for (let i = 0; i < cnt; i++) { let z = 0, s = 0, b; do { b = B[o++]; z |= (b & 127) << s; s += 7; } while (b & 128); p += z & 1 ? -((z + 1) >> 1) : z >> 1; I[i] = p; } return I; });
  return { n, pos, nor, col, F, SI, SW, ao, uv, lods };
}
// 產生幾何體；pal 為色票（名稱 → 色碼），沒有色票時檔案內就是最終顏色
export function modelGeo(m, pal) {
  const n = m.n, g = new THREE.BufferGeometry(), A = (k, a, s, nz) => g.setAttribute(k, new THREE.BufferAttribute(a, s, nz)); A('position', m.pos, 3); A('normal', m.nor, 3); A('color', colors(m, pal), 3); A('aFx', m.F, 4); A('skinIndex', m.SI, 4); A('skinWeight', m.SW, 4, true); A('aAo', m.ao, 1, true); if (m.uv) A('aUv', m.uv, 2);
  g.setIndex(new THREE.BufferAttribute(m.lods[0], 1)); g.lods = m.lods.map(I => new THREE.BufferAttribute(I, 1)); void n; return g;
}
export function colors(m, pal) { const n = m.n, out = new Float32Array(n * 3); if (pal) { const P = m.slots.map(s => C(pal[s] || '#ff00ff')); for (let i = 0; i < n; i++) { const a = P[m.col[i * 3]], b = P[m.col[i * 3 + 1]], t = m.col[i * 3 + 2] / 255; for (let c = 0; c < 3; c++) out[i * 3 + c] = a[c] + (b[c] - a[c]) * t; } } else for (let i = 0; i < n * 3; i++) out[i] = Math.pow(m.col[i] / 255, 2.2); return out; }
