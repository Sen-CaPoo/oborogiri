// 新頭目：鞍馬天狗、玉藻前、茨木童子
import { MORE, OniKing, steer, contact } from './bosses.js';
import { palCol, PAL_ID } from './shaders.js';
import { addLight, addDisturb, cam } from './render.js';
import { FX } from './vfx.js';
import { Sfx } from './audio.js';
import { frameOf } from './yokai.js';
import { slash, explode } from './weapons.js';
import { TAU, PI, rand, randi, clamp, lerp, damp, angDamp, hypot, smooth, ease, pick, wrapPi } from './util.js';
const S = Math.sin, K = Math.cos;

// 以妖怪模型放大繪製的頭目：body() 在妖怪群繪製時一併推入
class Beast {
  constructor(G, f, o) { this.G = G; this.f = f; Object.assign(this, { st: 'walk', t: 1.2, T: 1, ph: 0, at: -1, y: 0, fade: 0, camR: 6.6, camY: 2.2, camH: 1, tint: [1, 1, 1], act: { show() { } }, si: -1, did: 0 }, o); f.r = o.r; f.h = o.h; }
  body(H, dt, dk) { const f = this.f; if (f.hide && !this.showing) return; const d = Math.max(dk || 0, this.fade); if (d > .98) return; this.ph += dt * (this.rate || 1); H.push(this.id, f.x, this.y, f.z, f.yaw, this.sc, frameOf(this.ph, this.at), f.flash * .55, d, ...this.tint, 1); }
  face(dt, k = 6) { const f = this.f, P = this.G.P; f.yaw = angDamp(f.yaw, Math.atan2(P.x - f.x, P.z - f.z), k, dt); }
  set(k, t) { this.st = k; this.t = this.T = t; this.did = 0; this.si = -1; this.a = Math.atan2(this.G.P.x - this.f.x, this.G.P.z - this.f.z); }
  step(iv, n, fn, d0 = 0) { const i = Math.floor((this.T - this.t - d0) / iv); if (i !== this.si && i >= 0 && i < n) { this.si = i; fn(i); } }
  rest() { this.st = 'walk'; this.at = -1; this.t = this.f.hp < this.f.mhp * .5 ? .55 : 1.15; }
  eshot(o) { const f = this.f; this.G.eshots.push({ kind: 'fireball', x: f.x, y: .9, z: f.z, r: .34, sc: 1.6, dmg: f.dmg * .55, life: 3.4, pal: this.pal, tr: FX.trail({ pal: this.pal, w: .22, len: 9 }), ...o }); }
  dispose() { }
}

// ───── 鞍馬天狗：風刃、羽雨、連續俯衝、龍捲 ─────
class Kurama extends Beast {
  constructor(G, f) { super(G, f, { id: 'tenguB', sc: 2.7, r: 1.25, h: 3.9, pal: 'wind', rate: 1.1, camR: 6.2, camY: 2.4, tint: [.95, 1.12, 1.05] }); this.tw = []; }
  intro(k) { this.showing = true; this.y = (1 - ease.outCubic(clamp(k * 3))) * 9; this.f.yaw = .3; this.at = k > .5 ? clamp((k - .5) * 1.6) : -1; if (k > .3 && !this.land) { this.land = 1; cam.shake(.8); Sfx.play('wind', { vol: 1, rate: .7 }); FX.add('gnd', { type: 0, pal: 'wind', x: this.f.x, z: this.f.z, s: 7, life: .9 }); } if (Math.random() < .5) FX.burst(4, 2, this.f.x, 2, this.f.z, 6, 'shadow', { s: .14, a: 1, m: .6, up: .4, life: 1.2, g: -1 }); }
  update(dt) {
    const { G, f } = this, P = G.P, rage = f.hp < f.mhp * .5; this.t -= dt; this.y = .25 + S(this.ph * 2) * .1;
    if (this.st === 'walk') { this.face(dt); const d = steer(G, f, rage ? 4.4 : 3.4, dt, 2.4), a = Math.atan2(P.x - f.x, P.z - f.z); this.sd = this.sd || 1; f.x += K(a) * this.sd * 1.8 * dt; f.z -= S(a) * this.sd * 1.8 * dt; if (this.t <= 0) { this.sd *= -1; const o = ['gale', 'gale', 'dive', 'dive', 'feather', 'tornado']; if (d < 3.4) o.push('clap', 'clap'); this.go(pick(o)); } }
    else if (this.st === 'gale') { this.face(dt, 8); this.at = ((this.T - this.t) / .5) % 1; this.step(.5, rage ? 5 : 3, i => { const a = Math.atan2(P.x - f.x, P.z - f.z); Sfx.play('wind', { vol: .7, rate: 1.4 }); for (let q = -1; q <= 1; q++) { const b = a + q * (i % 2 ? .42 : .24), v = 9.5; this.eshot({ kind: 'moon', vx: S(b) * v, vz: K(b) * v, r: .5, sc: 1.35, life: 1.8, yaw: b, tr: FX.trail({ pal: 'wind', w: .5, len: 9 }) }); } FX.add('arc', { type: 0, pal: 'wind', x: f.x, y: 1.2, z: f.z, yaw: a, s: 3, e1: 2.6, e2: .5, life: .3 }); }, .3); if (this.t <= 0) this.rest(); }
    else if (this.st === 'dive') { const w = this.w; if (this.t > this.cd) { this.at = .2; this.y = 1.2; } else { if (!this.did) { this.did = 1; Sfx.play('dash', { vol: 1, rate: .7 }); this.tr = FX.trail({ pal: 'wind', w: 1.1, len: 12 }); } this.at = .85; this.y = .1; f.x += S(this.a) * 26 * dt; f.z += K(this.a) * 26 * dt; FX.push(this.tr, f.x, 1.3, f.z); if (this.t <= 0) { this.tr.dead = true; cam.shake(.4); if (this.rep-- > 0) this.go('dive', 1); else this.rest(); } } void w; }
    else if (this.st === 'feather') { this.at = .5; this.y = 1.6; this.step(.34, rage ? 7 : 5, i => { Sfx.play('kunai', { vol: .6, rate: .8 }); const n = 13; for (let k = 0; k < n; k++) { const a = k / n * TAU + i * .24, v = 5.2; this.eshot({ kind: 'feather', vx: S(a) * v, vz: K(a) * v, r: .26, sc: 2.1, life: 3, yaw: a, pal: 'shadow', turn: i % 2 ? .4 : -.4, tr: FX.trail({ pal: 'shadow', w: .10, len: 7 }) }); } }, .3); if (this.t <= 0) this.rest(); }
    else if (this.st === 'tornado') { this.at = clamp((this.T - this.t) / this.T); if (!this.did && this.t < .5) { this.did = 1; Sfx.play('wind', { vol: 1, rate: .6 }); const n = rage ? 5 : 3; for (let i = 0; i < n; i++) { const a = this.a + (i - (n - 1) / 2) * .8, e = FX.add('pil', { type: 2, pal: 'wind', x: f.x, y: 0, z: f.z, sx: 1.2, sy: 4, sz: 1.2, life: 6.5, light: palCol('wind', 2), lr: 3, li: .8, lk: () => 1 }); this.tw.push({ x: f.x + S(a) * 1.5, z: f.z + K(a) * 1.5, a, t: 6.5, e }); } } if (this.t <= 0) this.rest(); }
    else if (this.st === 'clap') { this.at = clamp((this.T - this.t) / this.T); if (this.t <= 0) this.rest(); }
    for (let i = this.tw.length - 1; i >= 0; i--) { const w = this.tw[i]; w.t -= dt; const d = Math.atan2(P.x - w.x, P.z - w.z); w.a += clamp(wrapPi(d - w.a), -dt * 1.1, dt * 1.1); w.x += S(w.a) * 3.4 * dt; w.z += K(w.a) * 3.4 * dt; w.e.x = w.x; w.e.z = w.z; addDisturb(w.x, w.z, 2, .9, 1); if (w.t < 6 && hypot(P.x - w.x, P.z - w.z) < 1.15) G.hurtPlayer(f.dmg * .7); if (w.t <= 0) this.tw.splice(i, 1); }
    contact(G, f, 1.5);
  }
  go(k, q) { const { G, f } = this, P = G.P, rage = f.hp < f.mhp * .5; this.set(k, { gale: rage ? 2.9 : 1.9, feather: rage ? 2.9 : 2.2, tornado: 1, clap: .95 }[k] || 1); if (k === 'dive') { const len = Math.min(11, hypot(P.x - f.x, P.z - f.z) + 3.4), w = q ? .42 : .78; this.cd = len / 26; this.t = this.T = w + this.cd; f.yaw = this.a; if (!q) this.rep = rage ? 3 : 1; G.hazard({ k: 'rect', pal: 'wind', x: f.x, z: f.z, yaw: this.a, len, w: 1.05, warn: w + this.cd * .5, dmg: f.dmg }); } if (k === 'clap') G.hazard({ k: 'circle', pal: 'wind', x: f.x, z: f.z, r: 4.1, warn: .82, dmg: f.dmg, f: () => { FX.add('arc', { type: 0, pal: 'wind', x: f.x, y: .8, z: f.z, s: 4.4, e1: 6.283, e2: .5, life: .5 }); FX.add('gnd', { type: 0, pal: 'wind', x: f.x, z: f.z, s: 6, life: .6 }); Sfx.play('slam', { vol: .8, rate: 1.3 }); cam.shake(.6); } }); }
  draw(rdt, time, dk) { const f = this.f; if (dk) for (const w of this.tw) w.e.dead = true; addLight(f.x, f.z, palCol('wind', 2), 5.5, 1); addDisturb(f.x, f.z, 3.4, .8, 1); if (!f.hide && !dk && rdt > 0 && Math.random() < rdt * 24) { const a = rand(TAU); FX.p(4, f.x + S(a) * 1.6, rand(.2, 3), f.z + K(a) * 1.6, K(a) * 4, rand(.4, 1.4), -S(a) * 4, .9, .12, .08, FX.pc.shadow[2], { a: 1, m: .8, d: 1.2, rs: rand(-6, 6) }); } }
}

// ───── 玉藻前：狐火螺旋、追魂狐火、花獄、九尾光線、幻身 ─────
class Tamamo extends Beast {
  constructor(G, f) { super(G, f, { id: 'kitsuneB', sc: 2.6, r: 1.15, h: 3.4, pal: 'petal', rate: .7, camR: 6.4, camY: 1.9, tint: [1.35, 1.12, 1.2] }); this.tl = 0; }
  intro(k) { this.showing = true; this.fade = 1 - clamp(k * 2.2); this.tl = clamp((k - .4) * 2.2); this.f.yaw = .35; if (k > .42 && !this.land) { this.land = 1; cam.shake(.5); Sfx.play('bell', { vol: 1, rate: .7 }); FX.add('gnd', { type: 1, pal: 'petal', x: this.f.x, z: this.f.z, s: 6, life: 2.4, e1: 3, e2: 1 }); } if (Math.random() < .6) FX.burst(3, 2, this.f.x, 1, this.f.z, 4, 'petal', { s: .12, a: 1, m: 1.1, g: -.5, life: 1.5 }); }
  update(dt) {
    const { G, f } = this, P = G.P, rage = f.hp < f.mhp * .5; this.t -= dt; const dx = P.x - f.x, dz = P.z - f.z, d = hypot(dx, dz) || 1; if (rage && !this.ph2) { this.ph2 = 1; G.ui.toast('九尾開屏', 'petal'); this.go('bloom'); }
    if (this.st === 'walk') { this.face(dt); this.sd = this.sd || 1; const v = d > 6 ? 3.6 : d < 3.6 ? -2.4 : 0; f.x += (dx / d * v + dz / d * this.sd * 2) * dt; f.z += (dz / d * v - dx / d * this.sd * 2) * dt; if (this.t <= 0) { this.sd = -this.sd; const o = ['spiral', 'fox', 'fox', 'charm', 'ray', 'blink']; if (rage) o.push('bloom', 'ray'); this.go(pick(o)); } }
    else if (this.st === 'spiral') { this.at = .5; this.step(.13, rage ? 26 : 19, i => { const arms = rage ? 4 : 3; for (let k = 0; k < arms; k++) { const a = k / arms * TAU + i * .23, v = 4.6; this.eshot({ vx: S(a) * v, vz: K(a) * v, turn: .15 }); } if (i % 3 === 0) Sfx.play('fire', { vol: .35, rate: 1.5 }); }, .35); if (this.t <= 0) this.rest(); }
    else if (this.st === 'fox') { this.face(dt); this.at = clamp((this.T - this.t) / this.T); if (!this.did && this.t < .75) { this.did = 1; Sfx.play('ofuda', { vol: .9, rate: .7 }); const n = rage ? 9 : 6; for (let i = 0; i < n; i++) { const a = this.a + PI + (i - (n - 1) / 2) * .4; this.eshot({ kind: 'fox', vx: S(a) * 7, vz: K(a) * 7, sc: 1.5, r: .38, life: 3.6 + i * .08, tr: FX.trail({ pal: 'petal', w: .26, len: 12 }), up: (s, dt) => { const w = Math.atan2(P.x - s.x, P.z - s.z), c = Math.atan2(s.vx, s.vz), n = c + clamp(wrapPi(w - c), -dt * 2.6, dt * 2.6); s.vx = S(n) * 6.6; s.vz = K(n) * 6.6; s.yaw = n; } }); } } if (this.t <= 0) this.rest(); }
    else if (this.st === 'charm') { this.at = .4; this.step(.20, rage ? 12 : 8, i => { const q = i % 3 ? rand(1, 4.5) : 0, a = rand(TAU), x = P.x + P.vx * .35 + S(a) * q, z = P.z + P.vz * .35 + K(a) * q; G.hazard({ k: 'circle', pal: 'petal', x, z, r: 1.5, warn: .95, dmg: f.dmg * .8, slow: .8, f: () => { FX.add('pil', { type: 1, pal: 'petal', x, y: 0, z, sx: 1.2, sy: 3.8, sz: 1, life: .7, light: palCol('petal', 2), lr: 4, li: 1.6 }); FX.burst(3, 10, x, .4, z, 5, 'petal', { s: .13, a: 1, m: 1 }); Sfx.play('fire', { vol: .4, rate: 1.2, x, z }); } }); }); if (this.t <= 0) this.rest(); }
    else if (this.st === 'ray') { this.at = .7; if (this.t <= 0) this.rest(); }
    else if (this.st === 'blink') { const k = 1 - this.t / this.T; this.fade = k < .35 ? k / .35 : k > .65 ? 1 - (k - .65) / .35 : 1; f.hide = this.fade > .6; if (k > .5 && !this.did) { this.did = 1; const a = rand(TAU); FX.burst(3, 22, f.x, 1.2, f.z, 6, 'petal', { s: .14, a: 1, m: 1 }); f.x = P.x + S(a) * 5; f.z = P.z + K(a) * 4.4; f.yaw = a + PI; FX.burst(3, 22, f.x, 1.2, f.z, 6, 'petal', { s: .14, a: 1, m: 1 }); Sfx.play('moon', { vol: .8, rate: 1.3 }); } if (this.t <= 0) { this.fade = 0; f.hide = false; this.go(pick(['fox', 'spiral'])); } }
    else if (this.st === 'bloom') { this.at = .6; this.step(.42, 6, i => { Sfx.play('ultholy', { vol: .25, rate: 1.3, gap: .2 }); const n = 20; for (let k = 0; k < n; k++) { const a = k / n * TAU + i * .16, v = 3.2 + 1.7 * Math.abs(S(a * 2.5 + i)); this.eshot({ vx: S(a) * v, vz: K(a) * v, sc: 1.45, r: .30, life: 3.4 }); } }, .3); if (this.t <= 0) this.rest(); }
    if (!f.hide) contact(G, f, 1.35);
  }
  go(k) { const { G, f } = this, rage = f.hp < f.mhp * .5; this.set(k, { spiral: rage ? 4 : 3.1, fox: 1.2, charm: rage ? 3 : 2.2, ray: 2.1, blink: .9, bloom: 3.2 }[k]); if (k === 'ray') { const n = rage ? 9 : 5; Sfx.play('charge', { vol: .9, rate: .8 }); for (let w = 0; w < (rage ? 2 : 1); w++) for (let i = 0; i < n; i++) { const a = this.a + (i - (n - 1) / 2) * (TAU / 9) + w * TAU / 18; G.after(w * .55, () => { const x = f.x, z = f.z; G.hazard({ k: 'rect', pal: 'petal', x, z, yaw: a, len: 12, w: .62, warn: 1.05, dmg: f.dmg * .9, f: () => { FX.add('bea', { type: 0, pal: 'petal', x, y: 1, z, yaw: 1.1, sx: x + S(a) * 12, sy: .7, sz: z + K(a) * 12, life: .5, e1: 12 }); if (!i) { Sfx.play('beam', { vol: .9 }); cam.shake(.6); } } }); }); } } }
  draw(rdt, time, dk) { // 九條光尾
    const f = this.f, vis = 1 - Math.max(this.fade, dk || 0); this.tl = this.G.mode === 'intro' ? this.tl : damp(this.tl, 1, 3, rdt); addLight(f.x, f.z, palCol('petal', 2), 6, 1.1 * vis); if (vis < .05) return; const s = S(f.yaw), c = K(f.yaw), bx = f.x - s * .95, bz = f.z - c * .95, L = (this.ph2 ? 3.7 : 2.9) * this.tl;
    for (let i = 0; i < 9; i++) { const q = (i - 4) / 4, sp = q * 1.25 + S(time * 1.5 + i * .9) * .10, pts = []; for (let k = 0; k < 12; k++) { const u = k / 11, r = L * u * (1 - Math.abs(q) * .12), w = S(time * 2.4 + i * 1.1 - u * 3.2) * .28 * u, side = S(sp) * r + w, up = 1.15 + (K(sp) * r * .72 + S(u * PI) * .55) * (1 - .15 * u), back = r * .34; pts.push(bx + c * side - s * back, up, bz - s * side - c * back); } FX.rib.put(pts, 12, .34 * (1 - Math.abs(q) * .15), i % 2 ? PAL_ID.petal : PAL_ID.holy, 0, .85 * vis, 1); }
    if (rdt > 0 && Math.random() < rdt * 26) FX.p(3, f.x + rand(-2, 2), rand(.4, 3.2), f.z + rand(-1.4, 1.4), rand(-.8, .8), rand(.4, 1.4), rand(-.5, .5), 1.4, .10, .07, FX.pc.petal[3], { a: 1, m: 1, rs: rand(-5, 5) });
  }
}

// ───── 茨木童子：酒吞鬼王的骨架，加上業火招式 ─────
class Ibaraki extends OniKing {
  constructor(G, f) { super(G, f); this.sc = 2.15; this.camR = 7.8; this.rig.set.u.uAccent.value.set(1.5, .34, .04, .32); }
  update(dt) {
    const { G, f } = this, P = G.P, rage = f.hp < f.mhp * .5; if (rage && !this.ph2) { this.ph2 = 1; G.ui.toast('第二形態・業火', 'fire'); this.rig.set.u.uAccent.value.w = .6; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, x = f.x + S(a) * 3.4, z = f.z + K(a) * 3.4; FX.add('pil', { type: 1, pal: 'fire', x, y: 0, z, sx: 1, sy: 4, sz: 1, life: 1 }); } Sfx.play('roar', { vol: 1, rate: .85 }); cam.shake(.9); this.go('rain'); }
    if (this.st === 'rain' || this.st === 'lines') {
      this.t -= dt; f.yaw = angDamp(f.yaw, Math.atan2(P.x - f.x, P.z - f.z), 3, dt); const i = Math.floor((this.T - this.t) / this.iv); if (i !== this.si && i < this.n) { this.si = i;
        if (this.st === 'rain') { const a = rand(TAU), r = i % 3 ? rand(1, 6.5) : 0, x = P.x + P.vx * .35 + S(a) * r, z = P.z + P.vz * .35 + K(a) * r * .85; G.hazard({ k: 'circle', pal: 'fire', x, z, r: 1.7, warn: .95, dmg: f.dmg * .85, f: () => { explode(G, x, z, 1.8, 0); Sfx.play('boom', { vol: .4, x, z }); FX.add('gnd', { type: 2, pal: 'fire', x, z, s: 1.6, life: 1.6, y: .04 }); } }); }
        else { const m = rage ? 6 : 4, a0 = this.a + i * (PI / m) * .7; Sfx.play('fire', { vol: .7 }); for (let k = 0; k < m; k++) { const a = a0 + k / m * TAU, x = f.x, z = f.z; G.hazard({ k: 'rect', pal: 'fire', x, z, yaw: a, len: 10, w: .75, warn: .85, dmg: f.dmg * .8, f: () => { for (let q = 1; q < 6; q++) FX.add('pil', { type: 1, pal: 'fire', x: x + S(a) * q * 1.8, y: 0, z: z + K(a) * q * 1.8, sx: .8, sy: 2.8, sz: 1, life: .55, t: -q * .03 }); if (!k) { cam.shake(.5); Sfx.play('boom', { vol: .6, rate: .8 }); } } }); } } }
      if (this.t <= 0) this.rest(); contact(G, f, 1.7); return;
    }
    super.update(dt);
  }
  go(k) { const r = Math.random(), rage = this.f.hp < this.f.mhp * .5; if (k !== 'rain' && this.st === 'walk' && !this.rep && r < .5) k = r < .26 ? 'rain' : 'lines'; if (k === 'jump' && !this.rep) this.rep = rage ? 3 : 1; if (k === 'rain' || k === 'lines') { this.st = k; this.si = -1; this.did = 0; this.a = Math.atan2(this.G.P.x - this.f.x, this.G.P.z - this.f.z); this.iv = k === 'rain' ? .15 : .75; this.n = k === 'rain' ? (rage ? 18 : 12) : (rage ? 4 : 3); this.t = this.T = this.iv * this.n + .8; this.f.hide = false; this.y = 0; return; } super.go(k); }
  rest() { if (this.rep > 0 && this.st === 'jump') { this.rep--; if (this.rep > 0) { super.go('jump'); return; } } this.rep = 0; super.rest(); }
  draw(rdt, time, dk) { const s = this.st, t = this.t; if (s === 'rain' || s === 'lines') { this.st = 'roar'; super.draw(rdt, time, dk); this.st = s; this.t = t; } else super.draw(rdt, time, dk); const f = this.f; if (rdt > 0 && !dk && Math.random() < rdt * 40) FX.p(10, f.x + rand(-1.2, 1.2), rand(0, 1.5), f.z + rand(-.8, .8), rand(-.4, .4), rand(2, 4.5), rand(-.4, .4), .7, .6, .1, FX.pc.fire[2], { a: .4, m: 1.1, rot: 0 }); addLight(f.x, f.z, palCol('fire', 2), 6.5, 1.1); }
  dispose() { this.rig.set.u.uAccent.value.w = 0; super.dispose(); }
}
MORE.kurama = Kurama; MORE.tamamo = Tamamo; MORE.ibaraki = Ibaraki;
