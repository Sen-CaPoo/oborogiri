// 爽快系統：狂瀾、神諭、神器、神威共鳴、賽錢箱、百鬼亂舞、各關異象
import * as THREE from 'three';
import { FX } from './vfx.js';
import { Sfx, Music } from './audio.js';
import { R, cam, addLight } from './render.js';
import { palCol, PAL_ID } from './shaders.js';
import { WEAPONS, WID } from './data.js';
import { ORACLE, OID, RELIC, RESO, slots, vowPow } from './arsenal.js';
import { slash, strike, explode, spikes } from './weapons.js';
import { comboReset, comboStats, comboTick, comboDash } from './combo.js';
import { TAU, PI, rand, randi, pick, clamp, lerp, hypot, ease, wrapPi } from './util.js';

const S = Math.sin, K = Math.cos, LC = {}; for (const p of ['fire', 'ice', 'bolt', 'holy', 'water', 'petal', 'moon', 'shadow', 'wind', 'blood']) LC[p] = palCol(p, 2);
const has = (G, id) => G.rel.has(id), up = (G, id) => G.rel.has(id) && !!G.save?.up?.[id]; // up：已開光
const pow = G => (G.lv * 7 + 45) * G.st.might * (1 + G.time / 1200); // 各種追加攻擊的基礎傷害

// ───── 開局與能力值 ─────
export function powReset(G, o) {
  const d = G.save || {}; G.kind = o.kind || 'night'; G.rel = new Set(G.kind === 'daily' ? [] : (d.eq || []).filter(k => RELIC[k] && d.rel?.[k]).slice(0, slots(d))); G.or = {}; G.oraQ = 0; G.oraN = 0; G.oraT = 38; G.fv = 0; G.fvT = 0; G.fvN = 0; G.fvMax = 1; G.box = null; G.boxT = 64; G.boxN = 0; G.offer = 0; G.feastT = 0; G.feastI = 0; G.mst = 0; G.dk = 1; G.dkT = 0; G.ward = 0; G.reso = {}; G.resN = 0; G.pw = { c: 0, b: 0, l: 0 }; G.prep = new Set(o.prep || []); G.mut = new Set(o.mut || []); G.mastR = d.mast?.[o.hero] || 0; G.fg = d.forge || {}; G.omT = 16; G.lastBoss = 999; G.coinN = 0; G.day = o.day || 0; comboReset(G);
}
// 開局的武器與贈禮（在角色數值算好之後）
export function powStart(G) {
  const w = G.weapons[0]; let lv = G.mastR >= 3 ? 4 : 1; if (has(G, 'kusanagi')) lv = Math.max(lv, up(G, 'kusanagi') ? 8 : 6); if (G.mastR >= 5) { w.evo = true; w.lv = 8; w.base = { ...w.D.evo.base }; } else while (w.lv < lv) G.upWeapon(w);
  G.oraQ += G.D.or + (has(G, 'magatama') ? up(G, 'magatama') ? 2 : 1 : 0) + (G.prep.has('ora') ? 1 : 0); if (G.prep.has('lv')) G.xpGift = 4; if (G.prep.has('life')) G.revives++; if (has(G, 'phoenix')) { G.phx = up(G, 'phoenix') ? 2 : 1; G.revives += G.phx; } else G.phx = 0; if (has(G, 'kagutsuchi')) G.ult = 100; if (has(G, 'tamate') || G.prep.has('orb')) G.orbT = up(G, 'tamate') ? 60 : 120;
  if (G.mut.has('armory')) { const c = WID.filter(k => k !== w.id); for (let i = 0; i < 4; i++) { const q = G.addWeapon(c.splice(Math.random() * c.length | 0, 1)[0]); while (q.lv < 3) G.upWeapon(q); } }
  if (G.kind === 'rush') { while (!w.evo && w.lv < 7) G.upWeapon(w); const c = WID.filter(k => k !== w.id); for (let i = 0; i < 2; i++) { const q = G.addWeapon(c.splice(Math.random() * c.length | 0, 1)[0]); while (q.lv < 5) G.upWeapon(q); } for (const p of [w.D.evo.need, G.weapons[1].D.evo.need]) G.passives[p] = Math.min(2, (G.passives[p] || 0) + 2); G.lv = 14; G.oraQ += 2; G.fv = .6; }
}
export function powStats(G, s) {
  const m = G.mastR, h = G.heroId, o = G.or, r = G.rel; Object.assign(s, { ultK: 1, ice: 0, frzK: 1.25, coin: 1, fvK: 1, fvD: 9, dashN: 1, dashC: 1, grade: 1, wmax: 6, noSlow: false, opt: 0 }); const cool = v => { s.cool *= 1 - v; };
  if (m >= 1) { s.might += .08; s.hp += .10; } if (m >= 2) { if (h === 'akane') s.might += .12; if (h === 'soma') { s.armor += 2; s.dur += .10; } if (h === 'shion') { cool(.08); s.move += .06; } if (h === 'hakua') { s.growth += .15; s.luck += .20; } if (h === 'oboro') { s.crit += .10; s.cdmg += .30; } if (h === 'shigure') { s.area += .12; s.regen += 1.2; } } { const v = vowPow(G.save?.vow || 0); s.might += v; s.hp += v; } if (m >= 4) { s.ult += .25; s.ultK += .5; }
  if (o.giant) { s.area += .35; s.might += .10; } if (o.haste) cool(.22); if (o.swarm) s.amt++; if (o.eye) { s.crit += .15; s.cdmg += .6; } if (o.tide) s.growth += .15; if (o.gold) s.coin *= 3; if (o.shatter) s.ice += .08; if (o.swallow) { s.dashN++; s.dashC *= .65; } if (o.feast) { s.fvK += .4; s.fvD += 4; } if (o.might) s.ult += .5;
  if (r.has('kozuchi')) { const u = up(G, 'kozuchi'); s.greed += u ? 1 : .6; s.might += Math.min(u ? 1.5 : 1, Math.floor(G.gold / (u ? 250 : 400)) * .05); } if (r.has('hagoromo')) { const u = up(G, 'hagoromo'); s.dashN += u ? 2 : 1; s.move += u ? .15 : .10; } if (r.has('onimen')) { const u = up(G, 'onimen'); s.fvK += u ? 1 : .6; if (u) s.fvD += 3; } if (r.has('gourd')) { s.might += up(G, 'gourd') ? .6 : .35; s.take *= 1.2; } if (r.has('hairpin')) { const u = up(G, 'hairpin'); s.ice += u ? .10 : .06; s.frzK = u ? 2.25 : 1.75; } if (r.has('sake')) { const u = up(G, 'sake'); s.hp += u ? .6 : .35; s.regen += u ? 3 : 1.5; } if (r.has('scale')) { s.armor += up(G, 'scale') ? 7 : 4; s.noSlow = true; } if (r.has('sight')) s.opt += up(G, 'sight') ? 2 : 1; if (r.has('omikuji')) s.grade = up(G, 'omikuji') ? 3 : 2; if (r.has('sundial')) cool(up(G, 'sundial') ? .22 : .15); if (up(G, 'shard')) s.might += .05 * G.weapons.filter(w => w.evo).length; if (r.has('tsukuyomi')) { const u = up(G, 'tsukuyomi'); s.crit += u ? .20 : .12; s.cdmg += u ? .8 : .5; } if (r.has('gogyo')) { s.wmax++; if (up(G, 'gogyo')) s.might += .15; } if (r.has('kagutsuchi')) { const u = up(G, 'kagutsuchi'); s.ultK += u ? 1.5 : .8; if (u) s.ult += .3; }
  if (G.prep.has('fever')) s.fvK += .5; if (G.prep.has('gold')) s.greed += .6; if (G.mut.has('golden')) s.greed *= 3; if (G.mut.has('frail')) { s.might *= 2.5; s.take *= 2; } s.might += G.mst * .04;
  if (G.fvT > 0) { s.might *= 1.4; cool(.35); s.area *= 1.15; s.move *= 1.15; s.magnet *= 2; }
  comboStats(G, s);
}

// ───── 狂瀾：連續祓除累積，滿了自動爆發 ─────
export function feverStart(G, dur) {
  const P = G.P; G.fvMax = G.fvT = dur || G.st.fvD; G.fv = 0; G.fvN++; if (G.save) G.save.fevers = (G.save.fevers || 0) + 1; G.recompute(); G.ui.fever(true); Sfx.play('ultname', { vol: .55, rate: 1.35 }); Sfx.play('fire', { vol: .7, rate: .7 }); cam.shake(.5); R.fx.flash = Math.max(R.fx.flash, .22); R.fx.radial = .22; FX.wave(P.x, .8, P.z, .06, 1.1, .9);
  FX.add('gnd', { type: 0, pal: 'fire', x: P.x, z: P.z, s: 7, life: .6, light: LC.fire, lr: 9, li: 2 }); FX.add('pil', { type: 1, pal: G.hero.el, x: P.x, y: 0, z: P.z, sx: 1.5, sy: 4.4, sz: 1, life: .8 }); FX.burst(1, 26, P.x, .6, P.z, 8, G.hero.el, { s: .11, life: .9 }); G.hitArea(P.x, P.z, 5, pow(G), { kb: 3, el: G.hero.el, noCrit: 1 }); for (const g of G.gems) if (!g.fly) g.fly = .01 + Math.random() * .3; Music.intensity(1);
}
function feverEnd(G) { const P = G.P; G.fvT = 0; G.recompute(); G.ui.fever(false); FX.add('gnd', { type: 0, pal: G.hero.el, x: P.x, z: P.z, s: 9, life: .7, light: LC[G.hero.el], lr: 11, li: 2 }); Sfx.play('boom', { vol: .7, rate: .8 }); cam.shake(.4); G.hitArea(P.x, P.z, 7, pow(G) * 1.6, { kb: 3, el: G.hero.el, noCrit: 1 }); }

// ───── 事件掛勾 ─────
export function powKill(G, f, o) {
  const s = G.st, q = G.pw; if (G.fvT <= 0) { G.fv += s.fvK * (f.elite ? 14 : 1) / (80 + G.time * 1.7); if (G.fv >= 1 && G.mode === 'play' && !G.over) feverStart(G); }
  if (G.or.burst && q.b >= 1 && Math.random() < .25) { q.b--; explode(G, f.x, f.z, 1.5 * Math.sqrt(s.area), pow(G) * .55, 'or', 'fire'); } if (f.frz > 0 && G.or.shatter && q.b >= 1) { q.b--; spikes(G, f.x, f.z, 1.5, pow(G) * .5, 'or', { n: 3, life: .45 }); }
  if (G.or.leech && ++q.l >= 15) { q.l = 0; G.heal(s.mhp * .03, false); } if (G.fvT > 0 && Math.random() < .07) G.drop('coin', f.x, f.z, { v: randi(2, 4) }); if (f.gold) lucky(G, f);
}
export function powCrit(G, f, d) { if (!G.or.chain || G.pw.c > 0) return; G.pw.c = .16; let c = f; const seen = new Set([f.uid]); for (let i = 0; i < 4; i++) { const n = G.nearest(c.x, c.z, 4.5, seen); if (!n) break; seen.add(n.uid); FX.bolt(c.x, .9, c.z, n.x, .9, n.z, 'bolt', { w: .10, n: 6, j: .3, life: .18 }); G.hurt(n, d * .5, 0, 0, { el: 'bolt', src: 'or', noCrit: 1 }); c = n; } }
export function powGuard(G) { // 回傳 true 代表這次傷害被抵銷
  const P = G.P, m = has(G, 'yata') && Math.random() < (up(G, 'yata') ? .45 : .3); if (!m && !(G.or.ward && G.ward >= 1)) return false; if (!m) G.ward = 0; P.inv = .5; Sfx.play('ice', { vol: .8, rate: .8 }); FX.add('gnd', { type: 0, pal: m ? 'moon' : 'ice', x: P.x, z: P.z, s: 5, life: .5, light: LC.ice, lr: 6, li: 1.5 }); FX.burst(4, 12, P.x, 1, P.z, 7, m ? 'moon' : 'ice', { s: .12, a: .6, life: .5 }); G.hitArea(P.x, P.z, 3.8, pow(G), { kb: 3.4, el: m ? 'moon' : 'ice' }); return true;
}
export function powDash(G) {
  comboDash(G); const P = G.P; const fu = up(G, 'fan'), fn = fu ? 2 : 1; if (has(G, 'fan')) for (let i = -fn; i <= fn; i++) { const a = Math.atan2(P.dx, P.dz) + i * .34; G.shoot({ x: P.x, z: P.z, vx: S(a) * 15, vz: K(a) * 15, dmg: pow(G) * (fu ? 1.35 : .9), r: 1.1, prc: 999, life: .95, o: { el: 'wind', kb: 1.6, src: 'rel' }, light: LC.wind, lr: 3, li: 1, up: (b, dt) => { b.q = (b.q || 0) - dt; if (b.q <= 0) { b.q = .08; FX.add('arc', { type: 0, pal: 'wind', x: b.x - S(a) * .6, y: .7, z: b.z - K(a) * .6, yaw: a, s: 1.9, e1: 2.2, e2: .45, life: .26 }); } } }); }
  if (G.or.thunder) G.after(.21, () => { Sfx.play('thunder', { vol: .5 }); cam.shake(.3); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, r = i % 2 ? 2.6 : 1.5; strike(G, P.x + S(a) * r, P.z + K(a) * r, 1.15, pow(G) * .55, 'or', { life: .22 }); } });
}
export const powUlt = G => { if (G.or.might) G.dkT = 9; };
export function powRevive(G) { if (G.phx) { G.phx--; G.P.hp = G.st.mhp; G.ui.toast('鳳凰涅槃', 'fire'); feverStart(G, 14); return true; } return false; }

// ───── 每格更新 ─────
export function powTick(G, dt) {
  const P = G.P, q = G.pw, s = G.st, o = G.or, t = G.time; q.b = Math.min(4, q.b + dt * 7); q.c -= dt; if (s.noSlow) P.slow = 0; if (G.dkT > 0) G.dkT -= dt; G.dk = (o.brink ? 1 + clamp(1 - P.hp / s.mhp) : 1) * (G.dkT > 0 ? 1.6 : 1); const every = (k, iv, f) => { q[k] = (q[k] ?? iv * .5) - dt; if (q[k] <= 0) { q[k] = iv; f(); } };
  if (G.mut.has('mania')) { if (G.fvT <= 0) feverStart(G, 9999); } else if (G.fvT > 0) { G.fvT -= dt; if (G.fvT <= 0) feverEnd(G); }
  if (has(G, 'kozuchi')) every('kz', 2, () => G.recompute());
  const iv = G.mut.has('rain') ? 25 : 62; if (G.oraT !== undefined && t >= G.oraT && !G.over && Object.keys(o).length + G.oraQ < OID.length) { G.oraT = t + iv; G.oraQ++; }
  if (o.ward) G.ward = Math.min(1, G.ward + dt / 9);
  if (o.tide) every('td', 10, () => { for (const g of G.gems) if (!g.fly) g.fly = .01 + Math.random() * .2; FX.add('gnd', { type: 8, pal: 'water', x: P.x, z: P.z, s: 8, life: .8 }); Sfx.play('magnet', { vol: .35 }); });
  if (o.judge) every('jd', 5, () => { const L = G.foes.filter(f => !f.dead && !f.hide && G.inView(f)).sort((a, b) => b.hp - a.hp).slice(0, 6); if (!L.length) return; Sfx.play('beam', { vol: .4, rate: 1.2 }); L.forEach((f, i) => G.after(i * .05, () => { FX.add('pil', { type: 0, pal: 'holy', x: f.x, y: 0, z: f.z, sx: .7, sy: 9, sz: .7, life: .5, light: LC.holy, lr: 4, li: 1.8 }); FX.add('gnd', { type: 0, pal: 'holy', x: f.x, z: f.z, s: 1.8, life: .35 }); G.hurt(f, pow(G) * 2.2, 0, 0, { el: 'holy', src: 'or' }); })); });
  if (o.star) every('st', 3, () => { const c = G.randomFoes(5); if (!c.length) return; let b = c[0], bn = -1; for (const f of c) { let n = 0; G.query(f.x, f.z, 2.4, () => { n++; }); if (n > bn) { bn = n; b = f; } } const x = b.x, z = b.z, tr = FX.trail({ pal: 'fire', w: .5, len: 9 }); let k = 0; G.shoot({ kind: 'fireball', ghost: true, sc: 3, x: x + 4, z: z - 5, vx: -4 / .42, vz: 5 / .42, y: 9, life: .42, tr, up: (m, dt) => { k += dt; m.y = lerp(9, .4, k / .42); }, end: () => { explode(G, x, z, 2.5, pow(G) * 1.5, 'or', 'fire'); Sfx.play('boom', { vol: .5, rate: .8, x, z }); cam.shake(.22); } }); });
  if (o.shade) every('sh', .7, () => { q.sa = (q.sa || 0) + 2.4; const n = G.nearest(P.x, P.z, 7), a = n ? Math.atan2(n.x - P.x, n.z - P.z) : q.sa, x = P.x + S(a) * 1.7, z = P.z + K(a) * 1.7; slash(G, x, z, a, 2.7 * s.area, pow(G) * .75, { pal: 'shadow', src: 'or', side: q.sd = -(q.sd || 1), type: 0, life: .3 }); G.actor.ghost(FX.pc.shadow[2], .35); });
  if (has(G, 'foxfire')) every('fx', 1.6, () => { for (let i = 0, m = up(G, 'foxfire') ? 5 : 3; i < m; i++) { const a = rand(TAU), b = G.shoot({ kind: 'fox', x: P.x, z: P.z, vx: S(a) * 7, vz: K(a) * 7, dmg: pow(G) * .55, r: .5, prc: 3, life: 2.4, sc: 1.15, o: { el: 'ice', kb: .6, src: 'rel' }, tr: FX.trail({ pal: 'ice', w: .2, len: 10 }), light: LC.ice, lr: 2, li: .7 }); b.up = (m, dt) => { if (!m.tq || m.tq.dead || m.hits.has(m.tq.uid)) m.tq = G.nearest(m.x, m.z, 10, m.hits); if (m.tq) { const d = Math.atan2(m.tq.x - m.x, m.tq.z - m.z), c = Math.atan2(m.vx, m.vz), n = c + clamp(wrapPi(d - c), -dt * 9, dt * 9); m.vx = S(n) * 12; m.vz = K(n) * 12; } }; } });
  if (has(G, 'drum')) every('dr', up(G, 'drum') ? 4 : 6, () => { const L = G.randomFoes(up(G, 'drum') ? 16 : 10); if (!L.length) return; Sfx.play('thunder', { vol: .5, rate: .8 }); FX.add('gnd', { type: 1, pal: 'bolt', x: P.x, z: P.z, s: 4, life: .7, e1: 2, e2: 2 }); L.forEach((f, i) => G.after(i * .04, () => strike(G, f.x, f.z, 1.2, pow(G) * .8, 'rel'))); });
  if (G.D.yomi && t > 25 && !G.over && G.freezeAll <= 0) every('ym', G.boss ? 5.2 : 3.4, () => { for (let i = 0, n = G.boss ? 2 : 4; i < n; i++) { const a = rand(TAU), r = i ? rand(1.8, 5.5) : 0, x = P.x + S(a) * r + P.vx * .5, z = P.z + K(a) * r + P.vz * .5; G.after(i * .12, () => G.hazard({ k: 'circle', pal: 'ice', x, z, r: 1.25, warn: 1.05, dmg: 13, f: () => { FX.add('pil', { type: 1, pal: 'ice', x, y: 0, z, sx: 1.0, sy: 3.6, sz: 1, life: .6, keep: 1, light: LC.ice, lr: 4, li: 1.3 }); Sfx.play('fire', { vol: .2, rate: .7, x, z }); } })); } }); // 黃泉：冥火從腳下竄出
  resoTick(G, dt); comboTick(G, dt); boxTick(G); feastTick(G, dt); omen(G, dt); if (G.mut.has('storm')) every('sm', .55, () => { const f = Math.random() < .7 && G.randomFoes(1)[0], a = rand(TAU), r = rand(2, 7), x = f ? f.x : P.x + S(a) * r, z = f ? f.z : P.z + K(a) * r; G.hazard({ k: 'circle', pal: 'bolt', x, z, r: 1.3, warn: .7, dmg: 12, f: () => { strike(G, x, z, 1.5, pow(G) * 1.4, 'or'); Sfx.play('thunder', { vol: .3, x, z }); } }); });
}

// ───── 神威共鳴 ─────
export function resoCheck(G) {
  const kn = has(G, 'knot'); for (const k in RESO) { const r = RESO[k], a = G.weapons.find(w => w.id === r.a), b = G.weapons.find(w => w.id === r.b), on = a && b && (kn ? a.evo || b.evo : a.evo && b.evo); if (on && !G.reso[k]) { G.reso[k] = { t: 1.2 }; G.resN++; if (G.save) { G.save.resoSeen = G.save.resoSeen || {}; G.save.resoSeen[k] = 1; } G.ui.reso(k); } }
}
function resoTick(G, dt) { for (const k in G.reso) { const r = G.reso[k]; r.t -= dt; if (r.t <= 0 && G.foes.length) { r.t = (has(G, 'knot') ? 3.5 : 7) * (G.fvT > 0 ? .6 : 1); CAST[k](G, pow(G) * (up(G, 'knot') ? 2.4 : 1.5)); } } }
const CAST = {
  guren(G, d) { const P = G.P, x = P.x, z = P.z; Sfx.play('ultfire', { vol: .5 }); FX.add('gnd', { type: 1, pal: 'fire', x, z, s: 6.5, life: 1.2, e1: 3, e2: 1.4 }); for (let r = 0; r < 3; r++) G.after(r * .16, () => { cam.shake(.35); const n = 5 + r * 3; for (let i = 0; i < n; i++) { const a = i / n * TAU + r * .4, q = 1.9 + r * 1.9, X = x + S(a) * q, Z = z + K(a) * q * .9; FX.add('pil', { type: 1, pal: 'fire', x: X, y: 0, z: Z, sx: .9, sy: 3.4, sz: 1, life: .75, light: LC.fire, lr: 3.5, li: 1.4 }); if (i % 2 === 0) FX.add('bil', { type: 2, pal: 'fire', x: X, y: .8, z: Z, s: 1.5, life: .5 }); G.hitArea(X, Z, 1.6, d, { el: 'fire', kb: 1.4, src: 'reso' }); } Sfx.play('boom', { vol: .45, rate: .8 + r * .15 }); }); },
  zero(G, d) { const P = G.P; Sfx.play('freeze', { vol: .6 }); R.fx.flash = Math.max(R.fx.flash, .18); FX.add('gnd', { type: 3, pal: 'ice', x: P.x, z: P.z, s: 9, life: 2, light: LC.ice, lr: 12, li: 1.4 }); for (const f of G.foes) if (!f.dead && !f.boss && G.inView(f, 1)) f.frz = Math.max(f.frz, f.elite ? .8 : 2); const L = G.randomFoes(9); L.forEach((f, i) => G.after(.25 + i * .05, () => spikes(G, f.x, f.z, 1.8, d * 1.1, 'reso', { n: 4 }))); },
  chidori(G, d) { let c = G.P; const seen = new Set(), P = G.P; Sfx.play('ultbolt', { vol: .5 }); const go = i => { if (i >= 24) return; const n = G.nearest(c.x, c.z, 7, seen) || G.nearest(P.x, P.z, 9, seen); if (!n) return; seen.add(n.uid); FX.bolt(c.x, .9, c.z, n.x, .9, n.z, 'bolt', { w: .26, n: 7, j: .3, life: .26, fork: i % 3 ? 0 : 2 }); FX.add('bil', { type: 0, pal: 'bolt', x: n.x, y: .9, z: n.z, s: 1.4, sz: .5, life: .2, light: LC.bolt, lr: 3, li: 1.6 }); G.hurt(n, d * 1.5, n.x - c.x, n.z - c.z, { el: 'bolt', kb: 1, src: 'reso' }); c = { x: n.x, z: n.z }; G.after(.022, () => go(i + 1)); }; go(0); cam.shake(.3); },
  yaoyorozu(G, d) { Sfx.play('ultholy', { vol: .45 }); G.heal(G.st.mhp * .05); const L = G.randomFoes(12), P = G.P; for (let i = 0; i < 12; i++) G.after(i * .05, () => { const f = L[i], a = i * 2.4, x = f ? f.x : P.x + S(a) * (1 + i * .4), z = f ? f.z : P.z + K(a) * (1 + i * .4); FX.add('pil', { type: 0, pal: 'holy', x, y: 0, z, sx: .95, sy: 9, sz: .95, life: .6, light: LC.holy, lr: 4, li: 1.6 }); FX.add('gnd', { type: 1, pal: 'holy', x, z, s: 1.7, life: .6, e1: 0, e2: 2 }); G.hitArea(x, z, 1.7, d, { el: 'holy', kb: 1, src: 'reso' }); }); },
  gekka(G, d) { const P = G.P; Sfx.play('ultmoon', { vol: .45 }); for (let i = 0; i < 12; i++) G.after(i * .055, () => { const a = i * 2.2, r = 1 + (i % 4); slash(G, P.x + S(a) * r, P.z + K(a) * r, a, 3.2, d * .75, { pal: 'moon', src: 'reso', side: i % 2 ? 1 : -1, sp: 3.4, life: .34, roll: rand(-.7, .7) }); if (i % 3 === 0) Sfx.play('slash', { vol: .4, rate: rand(1, 1.4), gap: .02 }); }); cam.shake(.35); },
  tensho(G, d) { const P = G.P, a0 = rand(TAU); Sfx.play('beam', { vol: .6, rate: 1.15 }); for (let w = 0; w < 2; w++) G.after(w * .3, () => { cam.shake(.35); for (let i = 0; i < 6; i++) { const a = a0 + i / 6 * TAU + w * .52, X = P.x + S(a) * 12, Z = P.z + K(a) * 12; FX.add('bea', { type: 0, pal: w ? 'petal' : 'holy', x: P.x, y: .85, z: P.z, yaw: .9, sx: X, sy: .85, sz: Z, life: .4, e1: 12 }); G.hitLine(P.x, P.z, X, Z, .6, d * .9, { el: w ? 'petal' : 'holy', kb: 1.4, src: 'reso' }); } FX.burst(3, 30, P.x, .9, P.z, 11, 'petal', { s: .14, a: 1, m: 1, g: -1.5, life: 1.2 }); addLight(P.x, P.z, LC.petal, 12, 2); }); },
};

// ───── 賽錢箱：用本場的銅錢換即時好處 ─────
export const boxCost = G => Math.round(60 * Math.pow(1.45, G.boxN) * G.SD.gold * G.D.g / 10) * 10;
function boxTick(G) {
  const b = G.box, P = G.P; if (!b) { if (G.time >= G.boxT && !G.over && !G.boss) { const a = rand(TAU), c = G.world.colliders; let x = 0, z = 0; for (let i = 0; i < 24; i++) { const r = rand(6, 10), q = a + i * .7; x = P.x + S(q) * r; z = P.z + K(q) * r * .85; let ok = true; for (let j = 0; j < c.length; j += 3) if (hypot(c[j] - x, c[j + 1] - z) < c[j + 2] + 1.8) { ok = false; break; } if (ok && !(G.orb && hypot(G.orb.x - x, G.orb.z - z) < 4)) break; } G.box = { x, z, t: 0, c: boxCost(G), no: 0 }; Sfx.play('bell', { vol: .55, rate: 1.3 }); if (!G.boxN) G.ui.tip('賽錢箱出現了，帶著足夠的銅錢靠近就能換取好運', 4600); } return; }
  b.t += G.dt; b.no -= G.dt; const d = hypot(P.x - b.x, P.z - b.z); if (d < 1.7) { if (G.gold >= b.c) { G.gold -= b.c; G.box = null; G.boxN++; G.offer++; G.boxT = G.time + 48; offering(G, b); } else if (b.no <= 0) { b.no = 3; G.ui.tip(`賽錢不足，還差 ${b.c - G.gold} 銅錢`, 1600); Sfx.play('back', { vol: .5 }); } } else if (b.t > 75 && d > 14) { G.box = null; G.boxT = G.time + 20; }
}
function offering(G, b) {
  Sfx.play('coin', { vol: .9 }); Sfx.play('chest', { vol: .7 }); R.fx.flash = Math.max(R.fx.flash, .2); FX.burst(8, 26, b.x, 1, b.z, 6, 'holy', { s: .26, g: -2, up: 1.6, life: 1 }); FX.add('pil', { type: 0, pal: 'holy', x: b.x, y: 0, z: b.z, sx: 1.4, sy: 10, sz: 1.4, life: .9, light: LC.holy, lr: 8, li: 2 }); G.heal(G.st.mhp * .25);
  const L = [['ora', 32], ['lv', 26], ['chest', 26], ['fever', G.fvT > 0 ? 0 : 16]]; let r = Math.random() * L.reduce((a, q) => a + q[1], 0), k = 'lv'; for (const q of L) { r -= q[1]; if (r <= 0) { k = q[0]; break; } }
  if (k === 'ora' && Object.keys(G.or).length + G.oraQ >= OID.length) k = 'lv'; if (k === 'ora') { G.oraQ++; G.ui.toast('神諭降臨', 'holy'); } if (k === 'lv') { G.xpGift = (G.xpGift || 0) + 2; G.ui.toast('大吉・連升兩級', 'wind'); } if (k === 'chest') { G.drop('chest', b.x, b.z, { evo: true }); G.ui.toast('寶匣現世', 'holy'); } if (k === 'fever') { G.ui.toast('神威附身', 'fire'); feverStart(G, 14); }
}

// ───── 百鬼亂舞：短時間湧出大量脆弱的妖怪 ─────
function feastTick(G, dt) {
  const F = G.kind === 'rush' ? [] : [.34, .72], g = G.SD.goal; if (G.feastI < F.length && G.time > g * F[G.feastI] && !G.boss && !G.over && !G.endless) { G.feastI++; G.feastT = 13; G.ui.toast('百鬼亂舞', 'blood'); Sfx.play('roar', { vol: .6, rate: 1.2 }); cam.shake(.6); if (G.fvT <= 0) feverStart(G, 13); }
  if (G.feastT > 0) { G.feastT -= dt; const cap = R.qi === 0 ? 220 : 330; G.pw.ft = (G.pw.ft || 0) - dt; if (G.pw.ft <= 0 && G.foes.length < cap) { G.pw.ft = .05; const W = Object.keys(G.wave()[1]).filter(k => k !== 'oni' && k !== 'nurikabe' && k !== 'yurei'); for (let i = 0; i < 2; i++) { const f = G.spawn(pick(W.length ? W : ['kooni'])); f.hp *= .3; f.mhp = f.hp; f.sp *= 1.25; } } }
}
// ───── 招福鬼：逃跑的金色小鬼 ─────
export function luckySpawn(G) { const f = G.spawn('kooni', undefined, undefined, { x: { gold: 1, life: 15 } }); f.hp = f.mhp = f.hp * 7; f.sp = 4.0; f.sc *= 1.35; f.kb = .1; G.ui.toast('招福鬼現身', 'holy'); Sfx.play('coin', { vol: .8, rate: .8 }); G.lk = f; }
function lucky(G, f) { for (let i = 0; i < 16; i++) G.drop('coin', f.x + rand(-1.4, 1.4), f.z + rand(-1.4, 1.4), { v: randi(6, 12) }); Sfx.play('fanfare', { vol: .5 }); FX.burst(8, 30, f.x, 1, f.z, 7, 'holy', { s: .28, life: 1.1 }); }

// ───── 各關異象：威力強大、敵我皆傷，可以引妖怪去踩 ─────
const OMEN = {
  bamboo(G) { const P = G.P, a = rand(PI), n = 3; for (let i = 0; i < n; i++) { const off = (i - 1) * 3.2 + rand(-.6, .6), cx = P.x + K(a) * off - S(a) * 9, cz = P.z - S(a) * off - K(a) * 9; G.after(i * .18, () => G.hazard({ k: 'rect', pal: 'wind', x: cx, z: cz, yaw: a, len: 18, w: .9, warn: 1.15, dmg: 14, f: () => { Sfx.play('wind', { vol: .6, rate: 1.4 }); const X = cx + S(a) * 18, Z = cz + K(a) * 18; FX.add('bea', { type: 0, pal: 'wind', x: cx, y: .7, z: cz, yaw: 1.5, sx: X, sy: .7, sz: Z, life: .4, e1: 18 }); G.hitLine(cx, cz, X, Z, 1, pow(G) * 3, { el: 'wind', kb: 2.4, src: 'om' }); cam.shake(.25); } })); } },
  snow(G) { const P = G.P; for (let i = 0; i < 5; i++) { const a = rand(TAU), r = i ? rand(2, 7) : 0, x = P.x + S(a) * r, z = P.z + K(a) * r * .85; G.after(i * .14, () => G.hazard({ k: 'circle', pal: 'ice', x, z, r: 1.7, warn: 1.1, dmg: 12, slow: 1.2, f: () => { spikes(G, x, z, 2, pow(G) * 2.4, 'om', { n: 6 }); cam.shake(.2); } })); } },
  sakura(G) { const P = G.P, a = rand(TAU), x = P.x + S(a) * 3.4, z = P.z + K(a) * 3; let tk = 0; Sfx.play('bell', { vol: .4, rate: 1.5 }); if (!G.pw.sk) { G.pw.sk = 1; G.ui.tip('站進花陣可以回復生命並大幅加快攻擊', 3600); } FX.add('gnd', { type: 1, pal: 'petal', x, z, s: 3.1, life: 9, e1: 3, e2: .5 }); FX.add('gnd', { type: 9, pal: 'petal', x, z, s: .1, life: 9, light: LC.petal, lr: 6, li: 1.1, lk: () => 1, alpha: 0 }); for (let i = 0; i < 30; i++) G.after(i * .3, () => { FX.burst(3, 2, x, .3, z, 2, 'petal', { r: 2, s: .13, a: 1, m: 1, g: .4, up: 2, life: 1.1 }); if (hypot(P.x - x, P.z - z) < 2.9) { G.heal(G.st.mhp * .012, false); for (const w of G.weapons) w.t -= .22; if (i % 4 === 0) FX.burst(8, 4, P.x, .6, P.z, 2, 'petal', { s: .2, g: 1, up: 2 }); } }); },
  inferno(G) { const P = G.P; for (let i = 0; i < 6; i++) { const a = rand(TAU), r = i ? rand(2, 7.5) : 0, x = P.x + S(a) * r + P.vx * .3, z = P.z + K(a) * r * .85; G.after(i * .12, () => G.hazard({ k: 'circle', pal: 'fire', x, z, r: 1.6, warn: 1.1, dmg: 15, f: () => { FX.add('pil', { type: 1, pal: 'fire', x, y: 0, z, sx: 1.25, sy: 4.6, sz: 1.2, life: .9, light: LC.fire, lr: 5, li: 2 }); explode(G, x, z, 1.9, pow(G) * 2.6, 'om', 'fire'); Sfx.play('boom', { vol: .3, x, z }); } })); } },
  moonsea(G) { const P = G.P, a = rand(TAU); for (let i = 0; i < 6; i++) { const q = -7.5 + i * 3, x = P.x + S(a) * q, z = P.z + K(a) * q; G.after(i * .13, () => G.hazard({ k: 'circle', pal: 'moon', x, z, r: 1.5, warn: 1, dmg: 15, f: () => { FX.add('pil', { type: 0, pal: 'moon', x, y: 0, z, sx: 1.2, sy: 10, sz: 1.2, life: .7, light: LC.moon, lr: 5, li: 2 }); G.hitArea(x, z, 1.9, pow(G) * 2.8, { el: 'moon', kb: 2, src: 'om' }); Sfx.play('pulse', { vol: .4, x, z }); } })); } },
};
function omen(G, dt) { const f = OMEN[G.world.S.id]; if (!f || G.over) return; G.omT -= dt; if (G.omT <= 0) { G.omT = rand(13, 18); f(G); } }

// ───── 繪製 ─────
export function powDraw(G, rdt) {
  FX.foe = 1;   const T = G.vt, P = G.P, b = G.box, m = G.mode, r = Math.random; if (b && m !== 'win') { const pu = .5 + .5 * S(T * 3); FX.shot('shrine', b.x, 0, b.z, 0, .82 * Math.min(1, b.t * 4 + .1)); addLight(b.x, b.z, LC.holy, 5, .8 + pu * .3); FX.L.gnd.put({ type: 10, x: b.x, y: .05, z: b.z, sx: 2, sy: 1, sz: 2, k: .25, pal: PAL_ID.holy, seed: .4, e1: 0, alpha: .4 }); FX.L.pil.put({ type: 0, x: b.x, y: 1.9, z: b.z, sx: .30, sy: 9, sz: .30, k: .25, pal: PAL_ID.holy, seed: .4, alpha: .4 }); if (rdt > 0 && r() < rdt * 8) FX.p(8, b.x + rand(-.9, .9), rand(.4, 1.8), b.z + rand(-.5, .7), 0, .9, 0, .9, .2, .05, FX.pc.holy[3]); }
  if (G.fvT > 0 && m === 'play') { const el = G.hero.el, id = PAL_ID[el], a = Math.min(1, G.fvT); FX.L.gnd.put({ type: 10, x: P.x, y: .052, z: P.z, sx: 2.1, sy: 1, sz: 2.1, k: .25, pal: id, seed: .7, e1: 2, alpha: .75 * a * Math.max(.4, FX.own) }); addLight(P.x, P.z, LC[el], 6, .8); if (rdt > 0) { if (r() < rdt * 60) { const q = rand(TAU), l = rand(.4, 1); FX.p(10, P.x + S(q) * l, rand(0, .4), P.z + K(q) * l, 0, rand(2, 4), 0, .55, .44, .1, FX.pc[el][2], { a: .4, m: 1.1, rot: 0 }); } G.pw.gh = (G.pw.gh || 0) - rdt; if (G.pw.gh <= 0 && P.sp > .4) { G.pw.gh = .10; G.actor.ghost(FX.pc[el][2], .22); } } }
  if (FX.lv.a < .5 && G.fvT <= 0 && m === 'play') FX.L.gnd.put({ type: 10, x: P.x, y: .052, z: P.z, sx: 1.15, sy: 1, sz: 1.15, k: .25, pal: PAL_ID[G.hero.el], seed: .7, e1: 1, alpha: .6 }); // 濃度調低時，腳下的光環讓自己的位置更好認
  if (G.or.ward && G.ward >= 1 && m === 'play') FX.L.bil.put({ type: 11, x: P.x, y: .98, z: P.z, sx: 1.3, sy: 1.3, sz: 1.1, k: .25, pal: PAL_ID.ice, seed: .2, e2: 0, alpha: .5 });
  FX.foe = 0;
}
// 方位指引
const _v = new THREE.Vector3(), MK = { on: false, off: false, x: 0, y: 0, a: 0, d: 0 };
export function boxMark(G) {
  const b = G.box; MK.on = MK.off = false; if (!b || G.mode !== 'play') return MK; const P = G.P, w = innerWidth, h = innerHeight, dx = b.x - P.x, dz = b.z - P.z, d = hypot(dx, dz) || 1; _v.set(b.x, 2.3, b.z).project(R.camera); if (d < 16 && Math.abs(_v.x) < .88 && Math.abs(_v.y) < .84) { MK.on = true; MK.x = (_v.x * .5 + .5) * w; MK.y = (.5 - _v.y * .5) * h; return MK; }
  const l = 40, t = w < h ? 206 : Math.min(h * .30, 150), bt = Math.min(h * .30, 164), cx = w / 2, cy = h / 2, ux = dx / d, uy = dz / d * .82, k = Math.min(ux ? (cx - l) / Math.abs(ux) : 1e9, uy ? (uy < 0 ? cy - t : cy - bt) / Math.abs(uy) : 1e9); MK.off = true; MK.x = cx + ux * k; MK.y = cy + uy * k; MK.a = Math.atan2(uy, ux); MK.d = Math.max(1, Math.round(d)); return MK;
}
// 神諭抽選
export function oraChoices(G) { const p = OID.filter(k => !G.or[k]), o = [], n = 3 + (G.st.opt || 0); while (o.length < n && p.length) o.push(p.splice(Math.random() * p.length | 0, 1)[0]); return o; }
export function oraTake(G, k) { G.or[k] = 1; G.oraN++; if (k === 'ward') G.ward = 1; G.recompute(); }

// ───── 中途存檔 ─────
export const powSnap = G => ({ kind: G.kind, rel: [...G.rel], or: { ...G.or }, oraQ: G.oraQ, oraN: G.oraN, oraT: G.oraT, fv: G.fv, fvN: G.fvN, boxT: G.box ? G.time : G.boxT, boxN: G.boxN, offer: G.offer, feastI: G.feastI, mst: G.mst, phx: G.phx, prep: [...G.prep], mut: [...G.mut], orbN: G.orbN, resoK: Object.keys(G.reso), rushT: G.kind === 'rush' ? G.SD.bosses : 0, day: G.day, xpGift: G.xpGift });
export function powLoad(G, s) { if (!s.or) return; for (const k of ['kind', 'oraQ', 'oraN', 'oraT', 'fv', 'fvN', 'boxT', 'boxN', 'offer', 'feastI', 'mst', 'phx', 'orbN', 'day', 'xpGift']) if (s[k] !== undefined) G[k] = s[k]; G.rel = new Set(s.rel); G.or = { ...s.or }; G.prep = new Set(s.prep); G.mut = new Set(s.mut); for (const k of s.resoK || []) if (RESO[k]) { G.reso[k] = { t: 3 }; G.resN++; } if (s.rushT) G.SD.bosses = s.rushT; comboReset(G); }
