// 神器合技：同時裝備特定神器時自動發動的連攜技
import { FX } from './vfx.js';
import { Sfx } from './audio.js';
import { R, cam, addLight, addDisturb } from './render.js';
import { palCol, PAL_ID } from './shaders.js';
import { COMBO, combosOf, comboMax } from './arsenal.js';
import { slash, strike, explode, spikes } from './weapons.js';
import { frameOf } from './yokai.js';
import { TAU, PI, rand, clamp, lerp, hypot, ease, wrapPi, pick } from './util.js';

const S = Math.sin, K = Math.cos, LC = {}; for (const p of ['fire', 'ice', 'bolt', 'holy', 'water', 'petal', 'moon', 'shadow', 'wind', 'blood']) LC[p] = palCol(p, 2);
const SRC = 'cmb', pow = G => (G.lv * 7 + 45) * G.st.might * (1 + G.time / 1200), L = (el, k = 2.2) => ({ el, kb: k, src: SRC });
// 每招的間隔（秒）；沒列出的由其他事件觸發
const CD = { fujin: 8, soryu: 9, nichi: 13, phoenix: 8, shuten: 6, kio: 5.4, fuku: 8, kyojin: 7, gogyo: 2.4, zan: 4.5, setsuka: 6, sanshu: 22, setsu: 18, hyakki: 16, takara: 21, amate: 20, oeyama: 16 };

export function comboReset(G) {
  G.cmb = combosOf([...G.rel]).map((id, i) => ({ id, x: comboMax(G.save || {}, id), t: Math.min(CD[id] || 9, 3 + i * 1.7) })); G.cmi = Object.fromEntries(G.cmb.map(c => [c.id, c])); G.act = []; G.sunT = 0; G.stT = 0; G.cmS = {};
}
export const cmbHas = (G, id) => G.cmi?.[id];
export function comboStats(G, s) {
  const q = G.cmi?.shuten; if (q && G.P.hp > s0(G) * .7) s.might += q.x ? .5 : .3; if (G.sunT > 0) s.cool *= .5; if (G.stT > 0) s.crit = 1;
}
const s0 = G => G.st.mhp || G.hero.hp;
// 持續型演出：u 為 0..1 的進度，回傳 false 可提前結束；draw 每個畫面呼叫一次
const act = (G, life, o) => { const a = { t: 0, life, ...o }; G.act.push(a); return a; };

export function comboTick(G, dt) {
  const P = G.P; if (!G.cmb) return;
  for (const c of G.cmb) { if (!CAST[c.id]) continue; c.t -= dt * (c.id === 'kio' && G.fvT > 0 ? 3 : 1); if (c.t <= 0) { if (!G.foes.some(f => !f.dead && !f.hide && G.inView(f))) { c.t = .4; continue; } c.t = CD[c.id]; cast(G, c); } }
  for (let i = G.act.length - 1; i >= 0; i--) { const a = G.act[i]; a.t += dt; if (a.t >= a.life || a.step?.(dt, a.t / a.life, a) === false) { a.end?.(a); G.act.splice(i, 1); } }
  for (const k of ['sunT', 'stT']) if (G[k] > 0) { G[k] -= dt; if (G[k] <= 0) G.recompute(); }
  const f = G.cmi.kitsune; if (f) { f.a = (f.a || 0) + dt * 2.3; f.k = (f.k || 0) - dt; if (f.k <= 0) { f.k = .22; ringPts(G, f, (x, z) => { G.hitArea(x, z, .8, pow(G) * .30, { el: 'ice', kb: .9, src: SRC, noCrit: 1 }); }); if (!G.cmS.kitsune) seen(G, 'kitsune'); } }
  const q = G.cmi.shuten; if (q) { const on = P.hp > G.st.mhp * .7; if (on !== q.on) { q.on = on; G.recompute(); } }
}
const ringPts = (G, f, fn) => { const P = G.P, m = f.x ? 2 : 1; for (let r = 0; r < m; r++) for (let i = 0; i < 9; i++) { const a = (r ? -f.a * .8 : f.a) + i / 9 * TAU, q = (r ? 3.5 : 2.3) * Math.sqrt(G.st.area); fn(P.x + S(a) * q, P.z + K(a) * q * .94, a, r, i); } };
const seen = (G, id) => { G.cmS[id] = 1; if (G.save) { (G.save.comboSeen = G.save.comboSeen || {})[id] = 1; } };
function cast(G, c) { if (!G.cmS[c.id]) { seen(G, c.id); G.ui.combo2(c.id, c.x); } CAST[c.id](G, pow(G), c.x); }
export function comboDash(G) { const c = G.cmi?.setsuka; if (c && c.t < CD.setsuka - .8) { c.t = CD.setsuka; cast(G, c); } }

// 妖怪最密的位置
function dense(G, n = 7, r = 2.6) { const L = G.randomFoes(n); let b = null, m = -1; for (const f of L) { let k = f.boss ? 14 : f.elite ? 5 : 0; G.query(f.x, f.z, r, () => { k++; }); if (k > m) { m = k; b = f; } } return b; }
const ground = (type, pal, x, z, s, life, o = {}) => FX.add('gnd', { type, pal, x, z, s, life, ...o });

const CAST = {
  // 兩道雷暴龍捲：太鼓環身擂響，龍捲沿途降下落雷
  fujin(G, d, x) {
    const P = G.P, n = x ? 4 : 2, a0 = G.dirTo(9), dur = 3.2; Sfx.play('thunder', { vol: .6, rate: .7 }); Sfx.play('wind', { vol: .6 }); cam.shake(.35); ground(1, 'bolt', P.x, P.z, 3.6, 1.6, { e1: 2, e2: 2.2 });
    act(G, 1.9, { draw(a, u) { const s = ease.outBack(clamp(u * 6)) * (u > .85 ? (1 - u) / .15 : 1) * .82; for (let i = 0; i < 7; i++) { const q = i / 7 * TAU + a.t * 1.1, b = 1 + .16 * Math.max(0, S(a.t * 15 - i)); FX.shot('taiko', P.x + S(q) * 1.9, 1.55 + .1 * S(a.t * 6 + i), P.z + K(q) * 1.75, q, s * b, -.25); } } });
    for (let i = 0; i < 6; i++) G.after(i * .22, () => { Sfx.play('boom', { vol: .3, rate: .6 + i * .05, gap: .05 }); ground(0, 'bolt', P.x, P.z, 2.4 + i * .3, .4); });
    for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * (x ? PI / 2 : PI) + (x ? 0 : PI / 2) * .35, r = 1.5; let w = a, tk = 0, th = rand(.2); const e = FX.add('pil', { type: 2, pal: 'wind', x: P.x, y: 0, z: P.z, sx: r, sy: 4.6, sz: r, life: dur, light: LC.wind, lr: 5, li: 1.1, lk: () => 1 }), e2 = FX.add('pil', { type: 2, pal: 'bolt', x: P.x, y: 0, z: P.z, sx: r * .55, sy: 4.0, sz: r * .55, life: dur }); G.shoot({ ghost: true, x: P.x, z: P.z, vx: 0, vz: 0, life: dur, up(b, dt) { w += S(b.t * 2.4 + i * 2) * dt * 1.7; b.vx = S(w) * 3.9; b.vz = K(w) * 3.9; e.x = e2.x = b.x; e.z = e2.z = b.z; addDisturb(b.x, b.z, r * 2.2, 1, 1); G.query(b.x, b.z, r * 2.4, (f, dx, dz) => { if (f.boss || f.big) return; const q = hypot(dx, dz) || 1, k = dt * 5 * (f.elite ? .2 : 1); f.x += (-dx / q - dz / q) * k; f.z += (-dz / q + dx / q) * k; }); tk -= dt; if (tk <= 0) { tk = .26; G.hitArea(b.x, b.z, r * 1.15, d * .55, L('wind', 0)); } th -= dt; if (th <= 0) { th = x ? .20 : .30; const q = rand(TAU), m = rand(.4, 2.2), X = b.x + S(q) * m, Z = b.z + K(q) * m; strike(G, X, Z, 1.2, d * .7, SRC); if (Math.random() < .5) Sfx.play('thunder', { vol: .22, rate: rand(.9, 1.3), x: X, z: Z }); } } }); }
  },
  // 蒼龍盤旋外擴，再沖天而起
  soryu(G, d, x) {
    const P = G.P; Sfx.play('ultice', { vol: .4, rate: .8 }); Sfx.play('wave', { vol: .7 }); G.heal(G.st.mhp * (x ? .10 : .06)); ground(12, 'water', P.x, P.z, 4.5, 2, { y: .04, alpha: .6 });
    for (let q = 0; q < (x ? 2 : 1); q++) { const D = 2.1, a0 = rand(TAU) + q * PI, sg = q ? -1 : 1, body = FX.trail({ pal: 'water', w: .95, len: 18 }), mane = FX.trail({ pal: 'ice', w: .34, len: 18 }); let tk = 0; G.shoot({ kind: 'dragon', ghost: true, sc: 2.1, life: D, x: P.x, z: P.z, light: LC.water, lr: 5, li: 1.4, tr: body, up(b, dt) { const u = b.t / D, a = a0 + sg * b.t * 6.2, r = u < .72 ? lerp(1.4, 4.4, u / .72) : lerp(4.4, 1.2, (u - .72) / .28), X = P.x + S(a) * r, Z = P.z + K(a) * r * .92, Y = u < .72 ? .9 + .3 * S(b.t * 7) : lerp(.9, 13, ease.inCubic((u - .72) / .28)); b.yaw = Math.atan2(X - (b.px ?? X), Z - (b.pz ?? Z)); b.pitch = u < .72 ? 0 : -(u - .72) * 4.2; b.px = X; b.pz = Z; b.x = X; b.z = Z; b.y = Y; b.vx = b.vz = 0; FX.push(mane, X, Y + .45, Z); addDisturb(X, Z, 2.4, 1, 1); tk -= dt; if (tk <= 0 && u < .8) { tk = .075; G.hitArea(X, Z, 1.6, d * .85, L('water', 3)); ground(8, 'water', X, Z, 2.2, .6, { alpha: .8 }); FX.burst(0, 5, X, .5, Z, 5, 'water', { s: .15, g: -10, life: .6, up: 1.6 }); } }, end() { mane.dead = true; if (!q) { cam.shake(.6); Sfx.play('boom', { vol: .6, rate: .8 }); ground(0, 'water', P.x, P.z, 7.5, .6, { light: LC.water, lr: 9, li: 1.6 }); FX.add('pil', { type: 1, pal: 'water', x: P.x, y: 0, z: P.z, sx: 1.7, sy: 9, sz: 1.7, life: .7 }); G.hitArea(P.x, P.z, 6, d * 1.6, L('water', 4)); } } }); }
  },
  // 時間停止
  nichi(G, d, x) {
    const P = G.P, T = x ? 3.2 : 2; G.freezeAll = Math.max(G.freezeAll, T); G.stT = T; G.recompute(); Sfx.play('ultmoon', { vol: .5, rate: 1.2 }); Sfx.play('bell', { vol: .7, rate: .6 }); R.fx.flash = Math.max(R.fx.flash, .2); FX.wave(P.x, .8, P.z, .05, 1.2, .9); for (const s of G.eshots) s.life = Math.min(s.life, .05);
    const cx = P.x, cz = P.z; ground(1, 'moon', cx, cz, 9.5, T, { e1: 1, e2: -.5, y: .055, keep: 1, alpha: .5 }); for (let i = 0; i < Math.floor(T / .5); i++) G.after(i * .5, () => { Sfx.play('hover', { vol: .8, rate: .7 + (i & 1) * .3 }); ground(8, i & 1 ? 'moon' : 'holy', cx, cz, 8, .7); });
    act(G, T, { draw(a, u) { const k = Math.min(1, u * 8, (1 - u) * 8), A = a.t * 1.3; for (const s of [0, 1]) { const q = A + s * PI, X = P.x + S(q) * 2.6, Z = P.z + K(q) * 2.4; FX.L.bil.put({ type: s ? 6 : 9, x: X, y: 2.5, z: Z, sx: .95 * k, sy: .95 * k, sz: 1, k: .3, pal: PAL_ID[s ? 'moon' : 'holy'], seed: .3, e2: 0, alpha: .9 * Math.max(.35, FX.own) }); addLight(X, Z, s ? LC.moon : LC.holy, 3.4, .9 * k); } } }); void d;
  },
  // 火鳥貫穿戰場，沿途留下火海
  phoenix(G, d, x) {
    const P = G.P; Sfx.play('ultfire', { vol: .5, rate: 1.2 }); Sfx.play('roarspider', { vol: .22, rate: 1.7 });
    for (let q = 0; q < (x ? 2 : 1); q++) G.after(q * .45, () => { const t = dense(G) || { x: P.x, z: P.z }, a = q ? (Math.random() < .5 ? 1 : -1) * rand(.9, 1.4) + PI / 2 : (P.fx >= 0 ? 1 : -1) * PI / 2 + rand(-.35, .35), D = 1.35, L0 = 13, v = L0 * 2 / D, tL = FX.trail({ pal: 'fire', w: .5, len: 16 }), tR = FX.trail({ pal: 'holy', w: .4, len: 16 }); let tk = 0; G.shoot({ ghost: true, x: t.x - S(a) * L0, z: t.z - K(a) * L0, vx: S(a) * v, vz: K(a) * v, life: D, light: LC.fire, lr: 6, li: 2.2, up(b, dt) { const w = S(b.t * 15) * .55; b.h = 1.5 + S(b.t * 7.5) * .2; b.w = w; for (const s of [-1, 1]) FX.push(s < 0 ? tL : tR, b.x + K(a) * s * 1.9, b.h + w * 1.2, b.z - S(a) * s * 1.9); addDisturb(b.x, b.z, 3, 1, 1); tk -= dt; if (tk <= 0) { tk = .07; G.hitArea(b.x, b.z, 2.1, d * 1.5, L('fire', 2.6)); const X = b.x + rand(-.5, .5), Z = b.z + rand(-.5, .5); ground(2, 'fire', X, Z, 1.7, 2.2, { y: .04, light: LC.fire, lr: 3, li: .6 }); for (let i = 1; i < 5; i++) G.after(i * .45, () => G.hitArea(X, Z, 1.4, d * .22, { el: 'fire', kb: 0, src: SRC, noCrit: 1 })); FX.burst(1, 5, b.x, b.h, b.z, 4, 'fire', { s: .11, life: .9, g: -1, r: .8 }); } }, end() { tL.dead = tR.dead = true; }, draw(b) { const s = 1.9; FX.shot('phx', b.x, b.h || 1.5, b.z, a, s); for (const q of [-1, 1]) FX.shot(q > 0 ? 'phxl' : 'phxr', b.x, b.h || 1.5, b.z, a, s, 0, q * ((b.w || 0) + .15)); } }); });
  },
  // 酒焰：繞身一圈的火舌
  shuten(G, d, x) {
    const P = G.P, a0 = G.dirTo(8); Sfx.play('fire', { vol: .6, rate: .8 }); G.heal(G.st.mhp * .05); for (let r = 0; r < (x ? 2 : 1); r++) for (let i = 0; i < 9; i++) G.after(r * .32 + i * .035, () => { const a = a0 + i / 9 * TAU * (r ? -1 : 1), q = 1.9 + r * 1.5, X = P.x + S(a) * q, Z = P.z + K(a) * q; FX.add('bil', { type: 2, pal: r ? 'petal' : 'fire', x: X, y: .8, z: Z, s: 1.7, life: .5, light: LC.fire, lr: 3.4, li: 1.3 }); FX.add('arc', { type: 1, pal: r ? 'petal' : 'fire', x: P.x, y: .7, z: P.z, yaw: a, s: q * 1.5, e1: 1.1, e2: .5, life: .34 }); G.hitArea(X, Z, 1.7, d * .75, L('fire', 2)); });
  },
  // 鬼王之手砸地
  kio(G, d, x) {
    const n = x ? 2 : 1, used = []; for (let i = 0; i < n; i++) { const t = dense(G, 8, 3) || G.P, X = t.x + (i ? rand(-2.6, 2.6) : 0), Z = t.z + (i ? rand(-1.8, 1.8) : 0); used.push([X, Z]); G.after(i * .22, () => { Sfx.play('roar', { vol: .18, rate: 1.5 }); ground(12, 'blood', X, Z, 2.8, .5, { alpha: .7 }); const yw = rand(-.5, .5); act(G, 1.15, { hit: 0, step(dt, u, a) { if (!a.hit && a.t > .30) { a.hit = 1; cam.shake(.55); Sfx.play('boom', { vol: .7, rate: .7, x: X, z: Z }); ground(7, 'blood', X, Z, 3.1, 1.6, { y: .035 }); ground(0, 'blood', X, Z, 4.4, .45, { light: LC.blood, lr: 6, li: 2 }); FX.burst(4, 12, X, .3, Z, 7, 'shadow', { s: .16, s1: .8, up: 2, g: -14, a: 1, m: .7, ci: 1, life: .7 }); G.hitArea(X, Z, 3, d * 2.1, L('blood', 3.4)); } }, draw(a, u) { const y = a.t < .30 ? lerp(8, 0, ease.inCubic(a.t / .30)) : a.t > .85 ? lerp(0, 6, ease.inCubic((a.t - .85) / .30)) : 0; FX.shot('onihand', X, y, Z, yw, 1.55 * Math.min(1, u * 9)); } }); }); } void used;
  },
  // 金幣雨
  fuku(G, d, x) {
    const P = G.P, n = x ? 44 : 24, k = 1 + Math.min(1.5, G.gold / 4000), T = G.randomFoes(n); Sfx.play('coin', { vol: .8 }); Sfx.play('fanfare', { vol: .25, rate: 1.3 }); for (let i = 0; i < n; i++) G.after(i * .028, () => { const f = T[i % Math.max(1, T.length)], a = rand(TAU), r = rand(1, 7), X = f && !f.dead ? f.x + rand(-.5, .5) : P.x + S(a) * r, Z = f && !f.dead ? f.z + rand(-.5, .5) : P.z + K(a) * r * .8, D = .36, sp = rand(8, 16); G.shoot({ kind: 'coin', ghost: true, sc: 2.6, x: X, z: Z, y: 8, life: D, up(b) { b.y = lerp(8, .3, b.t / D); b.pitch = b.t * sp; b.yaw = b.t * sp * .7; }, end() { ground(0, 'holy', X, Z, 1.6, .3, { light: LC.holy, lr: 2.6, li: 1.2 }); FX.burst(2, 4, X, .4, Z, 6, 'holy', { s: .09, st: .12, life: .3 }); G.hitArea(X, Z, 1.25, d * .85 * k, L('holy', 1.2)); if (i % 4 === 0) Sfx.play('coin', { vol: .3, rate: rand(.8, 1.4), gap: .03 }); if (Math.random() < (x ? .12 : .05)) G.drop('coin', X, Z, { v: 3 }); } }); });
  },
  // 神鏡列陣，光束折射
  kyojin(G, d, x) {
    const P = G.P, n = x ? 6 : 4, hop = x ? 8 : 4, D = 2.6; Sfx.play('ice', { vol: .5, rate: 1.4 }); const m = act(G, D, { tk: .3, i: 0, pos: i => { const a = i / n * TAU + G.vt * .9; return [P.x + S(a) * 2.3, 1.45, P.z + K(a) * 2.1, a]; }, step(dt, u, a) { a.tk -= dt; if (a.tk <= 0 && u < .9) { a.tk = x ? .16 : .24; const [mx, my, mz] = a.pos(a.i++ % n); let c = { x: mx, z: mz }, y = my, t = null; const sn = new Set(); Sfx.play('beam', { vol: .28, rate: rand(1.3, 1.7), gap: .05 }); for (let h = 0; h < hop; h++) { if (!h) { let bh = 0; for (const f of G.randomFoes(10)) if (f.hp > bh) { bh = f.hp; t = f; } } else t = G.nearest(c.x, c.z, 6.5, sn); if (!t) break; sn.add(t.uid); FX.add('bea', { type: 0, pal: h % 2 ? 'moon' : 'holy', x: c.x, y, z: c.z, yaw: .30, sx: t.x, sy: .85, sz: t.z, life: .24, e1: hypot(t.x - c.x, t.z - c.z), t: -h * .02 }); FX.add('bil', { type: 0, pal: 'holy', x: t.x, y: .9, z: t.z, s: 1.2, sz: .5, life: .2, t: -h * .02, light: LC.holy, lr: 2.6, li: 1.2 }); G.hurt(t, d * 1.25, t.x - c.x, t.z - c.z, L('holy', .8)); c = { x: t.x, z: t.z }; y = .85; } } }, draw(a, u) { const s = ease.outBack(clamp(u * 7)) * Math.min(1, (1 - u) * 7); for (let i = 0; i < n; i++) { const [X, Y, Z, q] = a.pos(i); FX.shot('mirror', X, Y + .08 * S(G.vt * 5 + i), Z, q, 1.25 * s, -.5); addLight(X, Z, LC.holy, 1.8, .5 * s); } } }); void m;
  },
  // 五行輪轉
  gogyo(G, d, x) { const c = G.cmi.gogyo; for (let i = 0; i < (x ? 2 : 1); i++) { ELEM[(c.i = (c.i || 0) + 1) % 5](G, d); } const P = G.P; ground(10, ['wind', 'fire', 'water', 'bolt', 'ice'][c.i % 5], P.x, P.z, 1.9, .9, { e1: 0, y: .05 }); },
  // 斬開整個畫面的一刀
  zan(G, d, x) {
    const P = G.P, t = dense(G, 9, 2), b = t ? Math.atan2(t.x - P.x, t.z - P.z) : Math.atan2(P.fx, P.fz); const one = (a, dl) => G.after(dl, () => { const X = 14; Sfx.play('ultmoon', { vol: .3, rate: 1.5 }); Sfx.play('slash', { vol: .8, rate: .7 }); G.actor.attack(1, .3); const ax = P.x - S(a) * X, az = P.z - K(a) * X, bx = P.x + S(a) * X, bz = P.z + K(a) * X; FX.add('bea', { type: 0, pal: 'moon', x: ax, y: .75, z: az, yaw: 1.1, sx: bx, sy: .75, sz: bz, life: .42, e1: X * 2 }); FX.add('bil', { type: 8, pal: 'white', x: P.x, y: .9, z: P.z, sx: 15, sy: 2.2, sz: .9, roll: Math.atan2(-K(a) * .8, S(a)), life: .30 }); for (let i = -3; i <= 3; i++) ground(9, 'moon', P.x + S(a) * i * 3.4, P.z + K(a) * i * 3.4, .1, .4, { light: LC.moon, lr: 4.5, li: 1.8, alpha: 0 }); G.hitLine(ax, az, bx, bz, 1.25, d * 2.4, { ...L('moon', 2.4), crit: .2 }); cam.shake(.4); G.hitstop(.03); }); one(b, 0); if (x) one(b + PI / 2, .16);
  },
  // 雪花綻放
  setsuka(G, d, x) {
    const P = G.P, X = P.x, Z = P.z, r = (x ? 5.6 : 4) * Math.sqrt(G.st.area); Sfx.play('freeze', { vol: .45, rate: 1.2 }); ground(3, 'ice', X, Z, r, 1.6, { light: LC.ice, lr: r * 1.4, li: 1.2 }); ground(1, 'ice', X, Z, r, .9, { e1: 3, e2: 1.8, y: .05 }); FX.burst(3, 26, X, .8, Z, 7, 'petal', { s: .14, a: 1, m: 1, g: -2, life: 1.2 }); FX.burst(9, 16, X, 1, Z, 5, 'ice', { s: .24, life: 1.2, g: -1, s1: .7 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; FX.add('arc', { type: 0, pal: i & 1 ? 'petal' : 'ice', x: X + S(a) * r * .3, y: .5, z: Z + K(a) * r * .3, yaw: a, pitch: -.5, s: r * .62, e1: 1.5, e2: .24, life: .7 }); } G.hitArea(X, Z, r, d * 1.1, { ...L('ice', 1), frz: 1 }); if (x) G.after(.55, () => { spikes(G, X, Z, r * .8, d * .9, SRC, { n: 8 }); });
  },
  // 三種神器：天孫降臨
  sanshu(G, d, x) {
    const P = G.P, X = P.x, Z = P.z - .4; P.inv = Math.max(P.inv, 3); for (const s of G.eshots) { if (s.tr) s.tr.dead = true; FX.burst(8, 4, s.x, s.y, s.z, 3, 'holy', { s: .2, life: .6 }); } G.eshots.length = 0; if (x) G.heal(G.st.mhp * .25); Sfx.play('ultholy', { vol: .7 }); Sfx.play('bell', { vol: .8, rate: .8 }); ground(1, 'holy', X, Z, 6.5, 2.6, { e1: 0, e2: .9, y: .05 });
    act(G, 2.3, { hit: 0, step(dt, u, a) { if (!a.hit && a.t > .95) { a.hit = 1; cam.shake(1); G.hitstop(.07); R.fx.flash = Math.max(R.fx.flash, .35); Sfx.play('ulthit', { vol: .8 }); FX.wave(X, .8, Z, .09, 1.2, 1); FX.add('pil', { type: 0, pal: 'holy', x: X, y: 0, z: Z, sx: 3.2, sy: 13, sz: 3.2, life: 1, light: LC.holy, lr: 14, li: 2.4 }); for (let i = 0; i < 3; i++) ground(0, 'holy', X, Z, 6 + i * 4, .6 + i * .16, { t: -i * .08 }); ground(7, 'holy', X, Z, 3.4, 1.8, { y: .035 }); for (const f of [...G.foes]) if (!f.dead && !f.hide && G.inView(f, 2)) G.hurt(f, d * (x ? 9 : 5.6) * (f.boss ? 1.6 : 1), f.x - X, f.z - Z, { ...L('holy', 3), crit: .2 }); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, r = 3 + (i % 3) * 1.7; FX.add('pil', { type: 0, pal: 'holy', x: X + S(a) * r, y: 0, z: Z + K(a) * r * .9, sx: .5, sy: 7, sz: .5, life: .7, t: -.03 * i }); } } }, draw(a, u) { const t = a.t, y = t < .95 ? lerp(12, 2.5, ease.inCubic(clamp((t - .55) / .40))) : 2.5, k = u > .85 ? (1 - u) / .15 : 1; if (t > .5) FX.shot('tsurugi', X, y * (k * .0 + 1), Z, G.vt * 0, 1.7 * k, PI / 2); const q = t * 2.6, r = 2.4, s = ease.outBack(clamp(t * 3)) * k; FX.shot('mirror', X + S(q) * r, 1.9, Z + K(q) * r * .8, q, 1.5 * s, -.4); FX.shot('magatama', X - S(q) * r, 1.9, Z - K(q) * r * .8, q + PI, 1.7 * s, -.4, S(t * 5) * .2); addLight(X, Z, LC.holy, 7, 1.2 * s); } });
  },
  // 雪、月、花
  setsu(G, d, x) {
    const P = G.P; Sfx.play('freeze', { vol: .8 }); ground(3, 'ice', P.x, P.z, 11, 2.6, { light: LC.ice, lr: 13, li: 1.2 }); FX.burst(9, 40, P.x, 3, P.z, 9, 'ice', { s: .24, life: 1.8, g: -2, r: 5, h: 2 }); for (const f of G.foes) if (!f.dead && !f.boss && G.inView(f, 1)) f.frz = Math.max(f.frz, f.elite ? 1 : 2.4); G.hitArea(P.x, P.z, 9, d * 1.2, L('ice', .4));
    const n = x ? 22 : 11; G.after(.55, () => { Sfx.play('ultmoon', { vol: .6 }); FX.add('bil', { type: 6, pal: 'moon', x: P.x, y: 5.2, z: P.z - 3, s: 3.6, life: 1.3, light: LC.moon, lr: 12, li: 1.4 }); }); for (let i = 0; i < n; i++) G.after(.6 + i * .85 / n, () => { const T = G.randomFoes(1)[0], a = i * 2.4, X = T ? T.x : P.x + S(a) * 4, Z = T ? T.z : P.z + K(a) * 3.4; slash(G, X, Z, a, 3.8, d * 1.1, { pal: 'moon', src: SRC, side: i % 2 ? 1 : -1, sp: 3.4, life: .36, roll: rand(-.8, .8), pitch: rand(-.4, .3) }); if (i % 2 === 0) Sfx.play('slash', { vol: .45, rate: rand(1, 1.4), gap: .02 }); cam.shake(.2); });
    G.after(1.65, () => { Sfx.play('wind', { vol: .7 }); Sfx.play('boom', { vol: .5, rate: 1.2 }); cam.shake(.7); FX.wave(P.x, .8, P.z, .06, 1.1, .9); for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) { const a = (i + r * .5) / 9 * TAU; FX.add('arc', { type: 0, pal: 'petal', x: P.x + S(a) * (1.4 + r * 1.9), y: .5, z: P.z + K(a) * (1.4 + r * 1.9), yaw: a, pitch: -.35 - (2 - r) * .3, s: 3.4 + r, e1: 1.5, e2: .24, life: .8, t: -r * .07 }); } FX.burst(3, 70, P.x, 1, P.z, 13, 'petal', { s: .15, a: 1, m: 1, g: -2, life: 1.8 }); G.hitArea(P.x, P.z, 10, d * 4, { ...L('petal', 3), crit: .15 }); });
  },
  // 幽冥妖怪列隊衝鋒
  hyakki(G, d, x) {
    const P = G.P, n = x ? 44 : 24, dir = P.fx >= 0 ? 1 : -1, L0 = 15, K0 = ['kooni', 'kitsune', 'oni', 'kasa', 'tengu', 'gaki', 'chochin', 'kumo']; Sfx.play('roar', { vol: .45, rate: .8 }); Sfx.play('bell', { vol: .6, rate: .5 }); const Q = Array.from({ length: n }, (_, i) => ({ id: K0[i % K0.length], o: -(i >> 1) * 1.05 - rand(.5), z: (i % 4 - 1.5) * 1.55 + rand(-.3, .3), s: K0[i % K0.length] === 'oni' ? 1.15 : 1.35, ph: Math.random() })), z0 = P.z - .3, x0 = P.x, D = 3.0 + n * .03; for (const q of Q) q.sp = 11.5;
    act(G, D, { tk: 0, step(dt, u, a) { a.tk -= dt; if (a.tk <= 0) { a.tk = .10; for (const [i, q] of Q.entries()) { const X = x0 + dir * (-L0 + a.t * q.sp + q.o); if (Math.abs(X - P.x) > 13) continue; if ((i + (a.n = (a.n || 0) + 1)) % 2) G.hitArea(X, z0 + q.z, 1.25, d * .85, L('shadow', 2)); if (i % 5 === 0) FX.burst(10, 1, X, .4, z0 + q.z, 1.2, 'ice', { s: .4, s1: .2, a: .4, life: .6, up: 1.5, g: 1 }); } } if (Math.random() < dt * 5) Sfx.play('stepw', { vol: .3, rate: .7 }); }, body(H, a) { for (const q of Q) { const X = x0 + dir * (-L0 + a.t * q.sp + q.o); if (Math.abs(X - P.x) > 16) continue; H.push(q.id, X, .06, z0 + q.z, dir > 0 ? PI / 2 : -PI / 2, q.s, frameOf(q.ph + a.t * 1.9, -1), .10, .16, .35, .75, 1.7, 1); if (q.id === 'chochin') addLight(X, z0 + q.z, LC.ice, 3, 1); } } });
  },
  // 寶船
  takara(G, d, x) {
    const P = G.P, dir = P.fx >= 0 ? 1 : -1, z0 = P.z + rand(-1.6, .4), x0 = P.x, D = 4.2, L0 = 15; Sfx.play('wave', { vol: .9, rate: .7 }); Sfx.play('fanfare', { vol: .5 }); let dn = 0; act(G, D, { tk: 0, cn: 0, step(dt, u, a) { const X = x0 + dir * lerp(-L0, L0, u); a.X = X; addDisturb(X, z0, 4.5, 1, 1); a.tk -= dt; if (a.tk <= 0) { a.tk = .10; for (let k = -1; k <= 1; k++) G.hitArea(X + k * 2, z0, 2.3, d * .75, L('holy', 4)); for (const s of [-1, 1]) { FX.add('arc', { type: 3, pal: 'water', x: X + dir * 2.2, y: .3, z: z0 + s * 1.2, yaw: dir * PI / 2 + s * .9, roll: s * .4, s: 2.1, e1: 2.2 * s, e2: .4, life: .5 }); } ground(8, 'water', X - dir * 1.4, z0, 3.4, .8, { alpha: .8 }); FX.burst(0, 6, X + dir * 2.4, .5, z0, 5, 'water', { s: .16, g: -10, life: .7, up: 1.6, r: 1 }); } a.cn -= dt; if (a.cn <= 0 && u > .12 && u < .9) { a.cn = .20; const T = G.randomFoes(1)[0], q = rand(TAU), tx = T ? T.x : X + S(q) * 4, tz = T ? T.z : z0 + K(q) * 4, D2 = .5, sx = X, sz = z0; Sfx.play('coin', { vol: .35, rate: rand(.8, 1.2) }); G.shoot({ kind: 'coin', ghost: true, sc: 3, x: sx, z: sz, vx: (tx - sx) / D2, vz: (tz - sz) / D2, life: D2, tr: FX.trail({ pal: 'holy', w: .2, len: 8 }), up(b) { b.y = 1.4 + S(b.t / D2 * PI) * 2.6; b.pitch = b.t * 14; }, end(b) { explode(G, b.x, b.z, 1.8, d * 1.1, SRC, 'holy'); } }); if (Math.random() < .7) G.drop('coin', X + rand(-1, 1), z0 + rand(-1.5, 1.5), { v: 3 }); } if (!dn && u > .5) { dn = 1; G.drop(x ? 'chest' : pick(['onigiri', 'mag', 'bell']), X, z0 + 1.2, x ? { evo: true } : {}); } }, draw(a, u) { const X = a.X ?? x0 - dir * L0, y = .10 + .12 * S(a.t * 3.2); FX.shot('ship', X, y, z0, dir * PI / 2, 2.4 * Math.min(1, u * 8, (1 - u) * 8), -.05 * S(a.t * 2.6), .06 * S(a.t * 2.1) + dir * .24); addLight(X, z0, LC.holy, 6, .5); } });
  },
  // 天照：太陽升起，日芒旋轉
  amate(G, d, x) {
    const P = G.P, T = x ? 7 : 5, n = x ? 8 : 4; G.sunT = T; G.recompute(); Sfx.play('ultholy', { vol: .5, rate: .8 }); Sfx.play('ultfire', { vol: .5, rate: .7 }); cam.shake(.5); act(G, T, { tk: 0, a0: rand(TAU), step(dt, u, a) { a.a0 += dt * 1.05; a.tk -= dt; if (a.tk <= 0) { a.tk = .16; for (let i = 0; i < n; i++) { const q = a.a0 + i / n * TAU, X = P.x + S(q) * 11, Z = P.z + K(q) * 11; FX.add('bea', { type: 0, pal: i & 1 ? 'fire' : 'holy', x: P.x + S(q) * .8, y: .8, z: P.z + K(q) * .8, yaw: .62, sx: X, sy: .5, sz: Z, life: .26, e1: 11, alpha: .8 }); G.hitLine(P.x, P.z, X, Z, .6, d * .55, L('fire', .8)); } G.hitArea(P.x, P.z, 3, d * .35, { el: 'fire', kb: 1, src: SRC, noCrit: 1 }); } }, draw(a, u) { const k = Math.min(1, u * 9, (1 - u) * 9), y = 4.4 * ease.outCubic(clamp(u * 6)), o = Math.max(.4, FX.own); FX.L.bil.put({ type: 9, x: P.x, y, z: P.z - 1.2, sx: 2.6 * k, sy: 2.6 * k, sz: 1, k: .3, pal: PAL_ID.fire, seed: .4, e2: 0, alpha: o }); addLight(P.x, P.z, LC.fire, 11, 1.5 * k); if (Math.random() < .5) FX.p(1, P.x + rand(-1, 1), y + rand(-1, 1), P.z - 1.2, rand(-2, 2), rand(-3, 1), rand(-1, 2), .9, .10, 0, FX.pc.fire[3]); } });
  },
  // 八記重鼓＋鬼掌
  oeyama(G, d, x) {
    const P = G.P, N = 8; for (let i = 0; i < N; i++) G.after(i * .20, () => { const r = 2.2 + i * .85; Sfx.play('boom', { vol: .5, rate: i % 2 ? .75 : .6 }); cam.shake(.28 + i * .04); ground(0, i % 2 ? 'fire' : 'blood', P.x, P.z, r * 1.1, .42, { light: LC.blood, lr: r, li: 1.4 }); FX.add('arc', { type: 1, pal: 'blood', x: P.x, y: .5, z: P.z, s: r, e1: 6.283, e2: .3, life: .36 }); G.hitArea(P.x, P.z, r, d * (.7 + i * .12), { ...L('blood', 1.6), frz: 0 }); if (x) G.query(P.x, P.z, r, f => { if (!f.boss) f.frz = Math.max(f.frz, .35); }); }); act(G, N * .20 + .5, { draw(a, u) { const s = ease.outBack(clamp(u * 7)) * Math.min(1, (1 - u) * 8); for (const q of [-1, 1]) FX.shot('taiko', P.x + q * 1.7, 1.5, P.z - .5, q * .3, 1.35 * s * (1 + .18 * Math.max(0, S(a.t * 31.4 + (q > 0 ? PI : 0)))), -.35); } }); G.after(N * .20 + .05, () => { CAST.kio(G, d * 1.7, true); });
  },
};
const ELEM = [
  (G, d) => { const P = G.P, a0 = rand(TAU); Sfx.play('wind', { vol: .4, rate: 1.3 }); for (let i = 0; i < 6; i++) { const a = a0 + i / 6 * TAU; G.shoot({ x: P.x, z: P.z, vx: S(a) * 13, vz: K(a) * 13, dmg: d * .8, r: 1, prc: 999, life: .8, o: L('wind', 1.6), light: LC.wind, lr: 2.6, li: .9, up(b, dt) { b.q = (b.q || 0) - dt; if (b.q <= 0) { b.q = .09; FX.add('arc', { type: 0, pal: 'wind', x: b.x - S(a) * .6, y: .7, z: b.z - K(a) * .6, yaw: a, s: 1.8, e1: 2.2, e2: .45, life: .26 }); } } }); } },
  (G, d) => { for (const [i, f] of G.randomFoes(4).entries()) G.after(i * .07, () => { Sfx.play('boom', { vol: .35, rate: rand(.9, 1.2), x: f.x, z: f.z }); explode(G, f.x, f.z, 1.8, d * 1.1, SRC, 'fire'); }); },
  (G, d) => { const P = G.P; Sfx.play('wave', { vol: .5 }); for (let i = 0; i < 3; i++) G.after(i * .12, () => { ground(0, 'water', P.x, P.z, 3 + i * 2, .5); ground(8, 'water', P.x, P.z, 3.4 + i * 2, .8); FX.add('arc', { type: 3, pal: 'water', x: P.x, y: .5, z: P.z, yaw: rand(TAU), s: 2.6 + i * 1.8, e1: 6.283, e2: .3, life: .5 }); G.hitArea(P.x, P.z, 3 + i * 1.8, d * .55, L('water', 2.6)); }); },
  (G, d) => { Sfx.play('thunder', { vol: .5 }); for (const [i, f] of G.randomFoes(9).entries()) G.after(i * .035, () => strike(G, f.x, f.z, 1.2, d * .8, SRC)); },
  (G, d) => { for (const [i, f] of G.randomFoes(4).entries()) G.after(i * .06, () => spikes(G, f.x, f.z, 1.9, d * .9, SRC, { n: 5 })); },
];

// 每個畫面的持續演出
export function comboDraw(G, H) {
  if (!G.cmb || G.mode === 'win' || G.mode === 'dying') return; for (const a of G.act) { a.draw?.(a, a.t / a.life); a.body?.(H, a); } for (const s of G.shots) s.draw?.(s);
  const f = G.cmi.kitsune; if (f) ringPts(G, f, (x, z, a, r, i) => { const y = .85 + .12 * S(G.vt * 5 + i); FX.shot('fox', x, y, z, r ? a - PI / 2 : a + PI / 2, 1.2); const T = f.tr = f.tr || [], k = r * 9 + i; if (i % (FX.lv.a < .5 ? 3 : 1) === 0) { if (!T[k] || T[k].dead) T[k] = FX.trail({ pal: r ? 'holy' : 'ice', w: .24, len: 8 }); FX.push(T[k], x, y, z); } if (i % 3 === 0) addLight(x, z, LC.ice, 2, .6); });
}
export const comboClear = G => { G.act = []; if (G.cmi?.kitsune?.tr) for (const t of G.cmi.kitsune.tr) if (t) t.dead = true; void clamp; void wrapPi; };
