// 稀世寶珠：夜行滿五分鐘後在場地隨機現世，碰觸後開出「生命／防禦／攻擊」三種祝福之一
import * as THREE from 'three';
import { FX } from './vfx.js';
import { Sfx, Music } from './audio.js';
import { R, cam, addLight } from './render.js';
import { U, palCol, PAL_ID } from './shaders.js';
import { TAU, PI, rand, clamp, lerp, damp, ease, hypot } from './util.js';

export const BOON_T = 60;                 // 祝福持續秒數（遊戲時間，升級與暫停時不會流失）
const FIRST = 300, GAP = [80, 130];       // 首顆現世時間、開啟後到下一顆的間隔（秒）
const LAND = .62, OPEN = 1.45, HOVER = 1.4; // 落地時間、開啟演出長度、懸浮高度
export const BOON = {
  life: { name: '生命祝福', ch: '生', pal: 'wind', col: '#36e0a0', fx: 3, desc: '生命全滿，最大生命 +50%，每秒回復 4%' },
  guard: { name: '防禦祝福', ch: '防', pal: 'ice', col: '#3cb6ff', fx: 1, desc: '受到的傷害 −80%，免疫減速，受擊時震退妖怪' },
  power: { name: '攻擊祝福', ch: '攻', pal: 'fire', col: '#ff5a1f', fx: 2, desc: '傷害 ×2，冷卻 −25%，會心率 +25%' },
};
const KEYS = Object.keys(BOON), S = Math.sin, K = Math.cos, GOLD = palCol('holy', 2), HOLY = PAL_ID.holy;
const kill = t => { if (t) for (const q of t) q.dead = true; };

// ───── 規則 ─────
export function orbReset(G) { G.orb = null; G.boon = null; G.opening = false; G.orbT = FIRST; G.orbN = 0; }
// 祝福對能力值的加成；由 G.recompute 在換算最大生命之前呼叫
export function boonStats(G, s) {
  s.take = 1; const k = G.boon?.k;
  if (k === 'life') { s.hp *= 1.5; s.regen += G.hero.hp * s.hp * .04; }
  if (k === 'guard') s.take = .2;
  if (k === 'power') { s.might *= 2; s.cool *= .75; s.crit += .25; }
}
// 開啟演出與剛開出祝福的片刻，先不跳升級與寶匣畫面
export const orbHold = G => G.opening || (G.boon && G.boon.t > (G.boon.mx || BOON_T) - 1.2);
export function orbTick(G, dt, rdt) {
  const b = G.boon, P = G.P, o = G.orb;
  if (b) {
    b.t -= dt; b.hit = Math.max(0, (b.hit || 0) - dt * 3.2); if (b.k === 'guard') P.slow = 0;
    if (b.k === 'life') { b.n = (b.n || 0) - dt; if (b.n <= 0) { b.n = 1; if (P.hp < G.st.mhp - 1) FX.num.add(P.x, 2, P.z, G.st.mhp * .04, [.45, 1, .6], .42); } }
    if (b.t <= 0) { boonEnd(G); G.ui.toast(BOON[b.k].name + '散去', BOON[b.k].pal); Sfx.play('back', { vol: .7, rate: .8 }); }
  }
  if (!o) { if (!G.over && G.time >= G.orbT && !(G.boss && G.boss.t < 1.2)) appear(G); return; }
  if (G.opening) return openTick(G, o, rdt);
  o.t += dt; if (!o.land && o.t >= LAND) land(G, o);
  if (o.land) for (const f of G.foes) { if (f.dead || f.boss) continue; const dx = f.x - o.x, dz = f.z - o.z, d = hypot(dx, dz), r = 1.9 + f.r; if (d < r && d > .01) { const k = Math.min(1, dt * 9) * (r - d) / d; f.x += dx * k; f.z += dz * k; } } // 靈光淨空：一般妖怪擠不進來，寶珠不會被遮住
  if (o.land && !G.over && hypot(P.x - o.x, P.z - o.z) < 1.25) open(G, o);
}
function boonEnd(G) { const b = G.boon; if (!b) return; kill(b.tr); G.boon = null; G.recompute(); FX.burst(8, 14, G.P.x, .6, G.P.z, 2.6, BOON[b.k].pal, { s: .2, g: 1, up: 2, life: .8 }); }
// 勝利時收起；無盡之夜會再次現世
export function orbClear(G) { if (G.orb) { kill(G.orb.tr); G.orb = null; G.orbT = G.time + 4; } G.opening = false; boonEnd(G); }
// 防禦祝福：每次受擊都把周圍妖怪震開
export function boonHit(G) {
  const b = G.boon, P = G.P; if (b?.k !== 'guard') return; b.hit = 1; R.fx.hurt = .4; Sfx.play('pulse', { vol: .55, rate: 1.25 });
  FX.add('gnd', { type: 0, pal: 'ice', x: P.x, z: P.z, s: 4.2, life: .45, light: palCol('ice', 2), lr: 5, li: 1.4 }); FX.burst(4, 8, P.x, 1, P.z, 7, 'ice', { s: .12, a: .6, life: .5 });
  G.hitArea(P.x, P.z, 3.5, (26 + G.lv * 5) * G.st.might, { kb: 3.4, el: 'ice', noCrit: 1 });
}

// 找一塊空地：避開石燈籠、樹與石頭，也避開會從鏡頭這側擋住寶珠的物件
function spot(G) {
  const P = G.P, c = G.world.colliders, B = G.boss; let best = [P.x + 6, P.z], bs = 1e9;
  for (let i = 0; i < 48 && bs > 0; i++) {
    const a = rand(TAU), r = rand(6, 11), x = P.x + K(a) * r, z = P.z + S(a) * r * .82; let bad = 0;
    for (let j = 0; j < c.length; j += 3) { const dx = c[j] - x, dz = c[j + 1] - z, q = c[j + 2]; if (hypot(dx, dz) < q + 1.5) bad += 4; else if (dz > 0 && dz < 4.5 && Math.abs(dx) < q + 1) bad++; }
    if (B && hypot(B.x - x, B.z - z) < 3.5) bad += 2; if (bad < bs) { bs = bad; best = [x, z]; }
  }
  return best;
}
function appear(G) {
  const [x, z] = spot(G); G.orb = { x, z, t: 0, y: 12, land: false, open: 0, k: null, e1: -1, ch: 0, pt: 0 };
  Sfx.play('ultname', { vol: .7, rate: 1.15 }); G.ui.toast('稀世寶珠現世', 'holy'); if (!G.orbN) G.ui.tip('碰觸光柱下的寶珠，開啟祝福', 5200);
  FX.add('gnd', { type: 1, pal: 'holy', x, z, s: 3.4, life: 1.5, e1: 0, e2: 1.8 });
}
function land(G, o) {
  o.land = true; const { x, z } = o; Sfx.play('bell', { vol: .9 }); Sfx.play('boom', { vol: .45, rate: 1.2, x, z }); cam.shake(.4); R.fx.flash = Math.max(R.fx.flash, .28); FX.wave(x, .6, z, .05, 1, .9);
  FX.add('gnd', { type: 0, pal: 'holy', x, z, s: 6.5, life: .8, light: GOLD, lr: 9, li: 2.4 }); FX.add('gnd', { type: 0, pal: 'white', x, z, s: 3.6, life: .5 }); FX.add('pil', { type: 0, pal: 'holy', x, y: 0, z, sx: 1.7, sy: 12, sz: 1.7, life: 1.1, alpha: 1.4 });
  FX.burst(8, 26, x, .6, z, 6, 'holy', { s: .28, g: -2, up: 1.8, life: 1.1 }); FX.burst(4, 16, x, .3, z, 5, 'petal', { s: .10, g: -3, up: 2, a: 1, life: 1.2, m: 1 });
  o.tr = ['wind', 'ice', 'fire'].map(pal => FX.trail({ pal, w: .11, len: 14 })); G.hitArea(x, z, 2.6, 30 + G.lv * 4, { kb: 3, el: 'holy', noCrit: 1 });
}

// ───── 開啟：時間放慢，三色輪轉後定格 ─────
function open(G, o) {
  G.opening = true; o.open = 0; o.k = KEYS[Math.random() * 3 | 0]; o.n = 15 + KEYS.indexOf(o.k); o.i = -1; o.x0 = o.x; o.z0 = o.z; kill(o.tr); o.tr = null; Music.duck(.4); Sfx.play('charge', { vol: 1 }); Sfx.play('magnet', { vol: .6, rate: .8 });
  FX.add('gnd', { type: 1, pal: 'holy', x: G.P.x, z: G.P.z, s: 3.6, life: .7, e1: 0, e2: 3 });
}
function openTick(G, o, rdt) {
  const P = G.P, t = o.open += rdt, k = clamp(t / (OPEN - .28)), i = Math.min(o.n, Math.floor(o.n * (1 - Math.pow(1 - k, 2.2)) + .001)); G.ts = .22; P.inv = Math.max(P.inv, .5); U.uDark.value = Math.min(.66, t * 3.4); R.fx.radial = .16 * k;
  if (i !== o.i) { o.i = i; const id = BOON[KEYS[i % 3]]; o.e1 = PAL_ID[id.pal]; o.pop = 1; Sfx.play(i === o.n ? 'combo' : 'roll', { vol: i === o.n ? .8 : .75, rate: .9 + i * .045, gap: .02 }); if (i === o.n) cam.shake(.25); }
  o.pop = Math.max(0, (o.pop || 0) - rdt * 6); o.ch = k; const q = ease.outCubic(clamp(t / .42)); o.x = lerp(o.x0, P.x, q); o.z = lerp(o.z0, P.z, q); o.y = lerp(HOVER, 3.0, q);
  if (t >= OPEN) reveal(G, o);
}
function reveal(G, o) {
  const P = G.P, B = BOON[o.k], pal = B.pal, c = palCol(pal, 2); G.opening = false; G.ts = 1; G.orb = null; G.orbN++; G.orbT = G.time + rand(...GAP); if (G.boon) kill(G.boon.tr);
  G.boon = { k: o.k, t: G.rel.has('tamate') ? G.save?.up?.tamate ? 120 : 90 : BOON_T, hit: 0 }; G.boon.mx = G.boon.t; G.recompute(); if (o.k === 'life') P.hp = G.st.mhp; P.inv = Math.max(P.inv, 1.2); Music.duck(1);
  Sfx.play('shatter', { vol: .6, rate: 1.15 }); Sfx.play('fanfare', { vol: .9 }); Sfx.play({ life: 'heal', guard: 'freeze', power: 'ultfire' }[o.k], { vol: .8 }); R.fx.flash = .34; cam.shake(.8); FX.wave(P.x, 1, P.z, .08, 1.1, 1); G.hitstop(.07);
  FX.add('bil', { type: 1, pal, x: P.x, y: 2.9, z: P.z, s: 3.0, life: .30, light: c, lr: 13, li: 1.6, alpha: .55 }); FX.add('pil', { type: 0, pal, x: P.x, y: 0, z: P.z, sx: 1.9, sy: 12, sz: 1.9, life: 1.2, alpha: .8 }); FX.add('pil', { type: 0, pal, x: P.x, y: 0, z: P.z, sx: .7, sy: 12, sz: .7, life: .8, alpha: .5 });
  FX.add('gnd', { type: 1, pal, x: P.x, z: P.z, s: 6, life: 1.6, e1: B.fx, e2: 1 }); for (let i = 0; i < 2; i++) FX.add('gnd', { type: 0, pal, x: P.x, z: P.z, s: 9 - i * 3, life: .9 - i * .15, t: -i * .10, y: .06 + i * .02, alpha: .9 - i * .3 });
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .4; FX.add('arc', { type: { life: 0, guard: 3, power: 1 }[o.k], pal, x: P.x, y: .6, z: P.z, yaw: a, pitch: -.75, s: 3.4, e1: 1.3, e2: .55, life: .6, t: -i * .02, alpha: .7 }); }
  FX.burst(9, 34, P.x, 2.6, P.z, 9, pal, { s: .20, s1: .5, g: -6, up: 1, life: 1.3 }); FX.burst(13, 18, P.x, 2.6, P.z, 11, pal, { s: .16, s1: .3, st: .14, life: .45, d: 2.5 }); FX.burst(8, 26, P.x, 1, P.z, 5, 'holy', { s: .26, g: 1, up: 2, life: 1.2 });
  G.hitArea(P.x, P.z, 6, (70 + G.lv * 12) * G.st.might, { kb: 3.6, el: pal, noCrit: 1 }); G.ui.boon(o.k);
}

// ───── 繪製（不依賴特效清單，暫停與升級畫面中也會維持） ─────
const put = (l, o) => FX.L[l].put({ y: .05, sx: 1, sy: 1, sz: 1, k: .25, type: 0, pal: HOLY, seed: .37, alpha: 1, ...o });
export function orbDraw(G, rdt) { const T = G.vt; if (G.orb && G.mode !== 'win') drawOrb(G, G.orb, T, rdt); const m = G.mode; if (G.boon && (m === 'play' || (m === 'ult' && G.uStage === 2))) drawBoon(G, G.boon, T, rdt); }
function drawOrb(G, o, T, rdt) {
  const op = G.opening, { x, z } = o, one = o.e1 >= 0, c = one ? palCol(KEYS.map(k => BOON[k].pal).find(p => PAL_ID[p] === o.e1), 2) : GOLD; if (!op) o.y = o.land ? HOVER + S(T * 2.1) * .11 : lerp(13, HOVER, ease.inCubic(clamp(o.t / LAND)));
  const y = o.y, pu = .5 + .5 * S(T * 3.2), gx = op ? o.x0 : x, gz = op ? o.z0 : z, fade = op ? clamp(1 - o.open * 3) : 1;
  put('bil', { type: 10, x, y, z, sx: 2.2 + (op ? o.ch * .5 + o.pop * .35 : pu * .10), sy: 2.2 + (op ? o.ch * .5 + o.pop * .35 : pu * .10), sz: op ? 1.2 : .05, k: T % 1000, e1: o.e1, e2: op ? .35 * o.ch + o.pop * .5 : pu * .12 });
  addLight(x, z, c, op ? 8 : 6.5, op ? 1.5 : .62 + pu * .3);
  if (fade > 0) { // 光柱、法陣、蓮座
    const p = one ? o.e1 : HOLY; const by = op ? HOVER : y; put('pil', { x: gx, y: by + .35, z: gz, sx: .50 + pu * .06, sy: 13, sz: .50 + pu * .06, pal: p, alpha: .62 * fade }); put('pil', { x: gx, y: by + .35, z: gz, sx: .17, sy: 13, sz: .17, pal: p, seed: .8, alpha: .6 * fade }); // 光柱從寶珠頂端射向夜空，不遮住寶珠本體
   
    if (o.land) { put('gnd', { type: 10, x: gx, z: gz, sx: 2.5, sz: 2.5, pal: p, e1: 3, alpha: .5 * fade }); FX.shot('lotus', gx, .02, gz, T * .5, 1.15 * (op ? fade : 1)); }
  }
  for (let i = 0; i < 2; i++) FX.shot('hoop', x, y, z, T * (i ? -1.5 : 1.1), 1 + i * .17 + (op ? o.ch * .25 : 0), (i ? 1.05 : .55) + S(T * .9 + i * 2) * .35, T * (op ? 5 : .8) * (i ? -1 : 1));
  if (rdt <= 0) return;
  if (o.tr) o.tr.forEach((t, i) => { const a = T * 2.6 + i * TAU / 3, r = 1.15, X = x + S(a) * r, Z = z + K(a) * r, Y = y + S(T * 2 + i * 2.1) * .45; FX.push(t, X, Y, Z); const pl = [PAL_ID.wind, PAL_ID.ice, PAL_ID.fire][i]; put('bil', { type: 0, x: X, y: Y, z: Z, sx: .46, sy: .46, sz: .2, k: .1, pal: pl }); });
  if (!o.land) { for (let i = 0; i < 3; i++) FX.p(1, x + rand(-.3, .3), y + rand(0, 1.4), z + rand(-.3, .3), rand(-.6, .6), rand(1, 4), rand(-.6, .6), .7, .10, 0, FX.pc.holy[3], { m: 2 }); return; }
  o.pt -= rdt; if (!op && o.pt <= 0) { o.pt = 1.25; FX.add('gnd', { type: 0, pal: 'holy', x, z, s: 4, life: 1, alpha: .5 }); }
  if (op) { if (Math.random() < rdt * 70) { const a = rand(TAU), r = rand(1.6, 3.2), v = 9; FX.p(2, x + S(a) * r, y + rand(-1.4, 1.2), z + K(a) * r, -S(a) * r * v, 0, -K(a) * r * v, .10, .07, .02, FX.pc[one ? KEYS.map(k => BOON[k].pal).find(p => PAL_ID[p] === o.e1) : 'holy'][3], { st: .05 }); } return; }
  if (Math.random() < rdt * 24) FX.p(8, x + rand(-1.3, 1.3), rand(.1, 1.8), z + rand(-1, 1), 0, rand(.8, 1.8), 0, rand(.7, 1.2), rand(.16, .30), .05, FX.pc[Math.random() < .6 ? 'holy' : 'white'][3]); if (Math.random() < rdt * 20) { const a = rand(TAU); FX.p(1, x + S(a) * .7, .1, z + K(a) * .7, S(a) * .4, rand(1.8, 4), K(a) * .4, rand(.8, 1.6), rand(.04, .08), 0, FX.pc.holy[2 + (Math.random() * 2 | 0)], { m: 2 }); }
}
function drawBoon(G, b, T, rdt) {
  const P = G.P, B = BOON[b.k], pal = PAL_ID[B.pal], el = (b.mx || BOON_T) - b.t, bl = (b.t < 8 ? .5 + .5 * S(T * (b.t < 3 ? 16 : 9)) : 1) * clamp(el * 3), c = palCol(B.pal, 2);
  put('gnd', { type: 10, x: P.x, z: P.z, y: .055, sx: 1.75, sz: 1.75, pal, e1: B.fx, alpha: 1.1 * (.35 + .65 * bl) }); addLight(P.x, P.z, c, 5, .55 + .5 * bl); put('pil', { x: P.x, y: 0, z: P.z, sx: 1.0, sy: 3.4, sz: 1.0, pal, alpha: .55 * bl });
  if (b.k === 'guard') { const s = 1.42 + b.hit * .16; put('bil', { type: 11, x: P.x, y: .98, z: P.z, sx: s, sy: s, sz: 1.1, pal, e2: b.hit, alpha: .35 + .65 * bl }); }
  if (rdt <= 0) return; const n = b.k === 'guard' ? 0 : 2; if (n && !b.tr) b.tr = Array.from({ length: n }, () => FX.trail({ pal: B.pal, w: b.k === 'power' ? .30 : .16, len: 16 }));
  if (b.tr) b.tr.forEach((t, i) => { const a = T * (b.k === 'power' ? 6.5 : 4.2) + i * PI; t.a = .25 + .75 * bl; FX.push(t, P.x + S(a) * .92, .95 + S(T * 2.4 + i * PI) * .62, P.z + K(a) * .92); });
  const r = Math.random;
  if (b.k === 'life') { if (r() < rdt * 16) FX.p(8, P.x + rand(-.8, .8), rand(.1, .9), P.z + rand(-.6, .6), 0, rand(1, 2), 0, .9, rand(.16, .26), .05, FX.pc.wind[3]); if (r() < rdt * 9) FX.p(4, P.x + rand(-.8, .8), .1, P.z + rand(-.6, .6), rand(-.5, .5), rand(1.2, 2.4), rand(-.5, .5), 1.1, .08, .05, FX.pc.wind[2], { a: 1, m: 1.1, rs: rand(-5, 5) }); }
  if (b.k === 'guard' && r() < rdt * 12) { const a = rand(TAU); FX.p(9, P.x + S(a) * 1.2, rand(.2, 1.6), P.z + K(a) * 1.2, 0, rand(.3, .9), 0, .8, .10, .03, FX.pc.ice[3], { m: 1.3, rs: 2 }); }
  if (b.k === 'power') { if (r() < rdt * 55) { const a = rand(TAU), q = rand(.5, .95); FX.p(10, P.x + S(a) * q, rand(0, .3), P.z + K(a) * q, rand(-.3, .3) - P.vx * .1, rand(1.6, 3.2), rand(-.3, .3) - P.vz * .1, .6, .42, .10, FX.pc.fire[2], { a: .4, m: 1.1, rot: 0 }); } if (r() < rdt * 18) FX.p(1, P.x + rand(-.7, .7), rand(.1, .8), P.z + rand(-.5, .5), rand(-.6, .6), rand(2, 4.4), rand(-.6, .6), .8, .06, 0, FX.pc.fire[3], { m: 2 }); }
}
// 主角描邊染上祝福的顏色
export function boonAccent(G, u) { const b = G.boon; if (!b || G.mode !== 'play') return; const c = palCol(BOON[b.k].pal, 2); u.uAccent.value.set(c.r * 1.2, c.g * 1.2, c.b * 1.2, b.t < 8 && S(G.vt * 9) < 0 ? 0 : .30 + .14 * S(G.vt * 4)); }

// ───── 方位指引：寶珠在畫面外時，回傳貼齊螢幕邊緣的位置與角度 ─────
const _v = new THREE.Vector3(), mark = { on: false, x: 0, y: 0, a: 0, d: 0 };
export function orbMark(G) {
  const o = G.orb; mark.on = false; if (!o || G.opening || G.mode !== 'play') return mark; const P = G.P, w = innerWidth, h = innerHeight, dx = o.x - P.x, dz = o.z - P.z, d = hypot(dx, dz);
  _v.set(o.x, HOVER, o.z).project(R.camera); if (d < 16 && Math.abs(_v.x) < .90 && Math.abs(_v.y) < .84) return mark;
  const l = 44, t = w < h ? 206 : Math.min(h * .30, 150), b = Math.min(h * .30, 164), cx = w / 2, cy = h / 2, ux = dx / d, uy = dz / d * .82, k = Math.min(ux ? (cx - l) / Math.abs(ux) : 1e9, uy ? (uy < 0 ? cy - t : cy - b) / Math.abs(uy) : 1e9);
  mark.on = true; mark.x = cx + ux * k; mark.y = cy + uy * k; mark.a = Math.atan2(uy, ux); mark.d = Math.max(1, Math.round(d)); return mark;
}
