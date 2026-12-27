// 烘焙妖怪與頭目：沿用 js/yokai.js、js/bossgeo.js 的造型程式，以更細的格子雕塑，加上表面起伏與配件，再減面並計算接觸陰影
import { THREE, Sculpt, mergeGeos, solid, surf, lock, clamp, lerp, TAU, PI, smooth, RNG, noise, ridge, bump, displace, normals, simplify, bakeAO, slab as slab0, tube as tube0, lathe as lathe0, ball as ball0, ring as ring0, V, S, K } from './kit.js';
import { C as HEX } from '../js/sdf.js';
import { YOKAI, horn, glow, mix3 } from '../js/yokai.js';
import * as BG from '../js/bossgeo.js';
import { EXTRA } from './extras.js';
import { SLOTS, C2 } from './kit.js'; import { ctx, HS } from './body.js'; import { head, hair } from './head.js';
const BUDGET = { kooni: 6200, onibi: 2600, chochin: 5200, kasa: 5200, kumo: 6000, gaki: 6200, ittan: 3000, kitsune: 6800, nurikabe: 7000, tengu: 8200, oni: 10500, yurei: 5600 };
// 依材質給不同的表面：皮膚筋肉、木紋、石面
const rough = { gaki: 1.4, oni: 1.2, kooni: 1, kumo: 1.3, nurikabe: 2.2, tengu: .8, kitsune: 1.1 };
// 色票槽位 → 實際顏色
const resolve = (g, pal) => { const Q = g.attributes.color.array; for (let i = 0; i < Q.length; i += 3) { const a = HEX(pal[SLOTS[Q[i]]] || '#ff00ff'), b = HEX(pal[SLOTS[Q[i + 1]]] || '#ff00ff'), t = Q[i + 2]; for (let c = 0; c < 3; c++) Q[i + c] = a[c] + (b[c] - a[c]) * t; } return g; };
async function jorogumoHead() { const sp = { f: 1, hairStyle: 'oiran' }, c = ctx(sp), pal = { skin: '#fbeef0', hair0: '#1a1230', hair1: '#33205a', hair2: '#8a3cc8', hairDark: '#0c0818', gold: '#ecb84c', bow: '#e02848', bow2: '#ff8aa6', gem: '#ff4a5a', white: '#fff6ee', dark: '#1a0a14' }, hr = await hair(c), G = [...await head(c), ...hr.out], k = BG.JH / HS; for (const r of hr.ropes) G.push(lock(r.pts, t => r.W[Math.round(t * r.seg)], t => r.T[Math.round(t * r.seg)], { c0: C2(r.a, r.b, 0), c1: C2(r.a, r.b, 1), gp: t => r.G[Math.round(t * r.seg)], seg: r.seg, sides: 8, center: [0, c.J.chin, 0], bone: 4, mat: 2, sphere: .3 })); return Promise.all(G.map(async g => { const B = g.attributes.skinIndex.array, P = g.attributes.position.array; for (let i = 0; i < B.length; i += 4) B[i] = 3; for (let i = 0; i < P.length; i += 3) { P[i] *= k; P[i + 1] = (P[i + 1] - c.J.chin) * k + BG.JC; P[i + 2] = P[i + 2] * k + BG.JZ; } return resolve(g.index.count > 600 ? await simplify(g, .3, .004) : g, pal); })); }
export async function buildFoe(k, id, encode) {
  let list, tris, lods = [], ao; const base = id.replace(/B$/, ''), big = base !== id; if (k === 'foe') { Sculpt.q = big ? .24 : .42; list = YOKAI[base].build(); tris = big ? 34000 : BUDGET[id] || 5500; } else { if (id === 'jorogumo') BG.PARTS.jorogumo = await jorogumoHead(); Sculpt.q = .55; list = BG.buildBoss(id); if (!Array.isArray(list)) list = [list]; tris = { oniking: 70000, jorogumo: 80000, gasha: 80000 }[id] || 70000; lods = [.35]; } Sculpt.q = 1;
  if (EXTRA[base]) list.push(...await EXTRA[base]()); const amp = rough[base] || 0, H = k === 'foe' ? YOKAI[base].h : 3; list = list.filter(Boolean); if (amp) for (const g of list) if (g.index.count > 9000) displace(g, (x, y, z) => { const q = 9 / H; return amp * H * (.0036 * (ridge(x * q, y * q * .8, z * q) - .5) + .0018 * (noise(x * q * 3.1, y * q * 3.1, z * q * 3.1) - .5)); });
  const g0 = mergeGeos(list), n0 = g0.index.count / 3; const g = n0 > tris ? await simplify(g0, tris / n0, .02) : g0; ao = bakeAO(g, [], { dist: H * .16, rays: 40, gain: 1.15, bias: H * .002 }); const r = await encode(g, { ao, lods }); r.meta = { src: n0 | 0 }; return r;
}
