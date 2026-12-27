// 音訊播放：雙軌動態配樂、環境音、帶空間感的音效（變體輪替、左右定位、場景殘響、重擊壓低配樂）
import { clamp } from './util.js';
let ctx = null, mG, sG, aG, out, send, rev, sfxBuf = null, sfxMap = null, sfxOff = 0; const raw = {}, bufs = {}; let info = null, vm = .7, vs = .8;
const get = async (u, prog) => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); const t = await r.arrayBuffer(); prog && prog(t.byteLength); return t; };
// 各場景的殘響：長度、高頻衰減、混合量
const ROOM = { open: [1.1, 3600, .16], snow: [1.6, 2600, .20], sea: [2.8, 5200, .30], hall: [2.2, 4200, .26] };
const makeRoom = k => { const [len, lp] = ROOM[k], n = ctx.sampleRate * len | 0, b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let z = 0; for (let i = 0; i < n; i++) { const t = i / n, a = Math.exp(-lp * (1 - t * .7) * 6.283 / ctx.sampleRate); z = z * a + (Math.random() * 2 - 1) * (1 - a); d[i] = z * Math.pow(1 - t, 2.6) * Math.min(1, i / 400 + .1); } for (let q = 0; q < 7; q++) d[(.006 + Math.random() * .06) * ctx.sampleRate | 0] += (Math.random() < .5 ? -1 : 1) * .35; let e = 0; for (const v of d) e += v * v; e = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= e; } return b; };

export const AudioSys = {
  async preload(prog) { try { info = await (await fetch('audio/music.json')).json(); const s = await (await fetch('audio/sfx.json')).json(); sfxMap = s; raw.sfx = await get('audio/sfx.mp3', prog); raw.title = await get('audio/title.mp3', prog); } catch (e) { console.warn('audio', e); } },
  // 必須由使用者操作觸發
  async unlock() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; } try {
      const AC = window.AudioContext || window.webkitAudioContext; ctx = new AC({ latencyHint: 'interactive' }); const c = ctx.createDynamicsCompressor(); c.threshold.value = -10; c.knee.value = 8; c.ratio.value = 6; c.attack.value = .003; c.release.value = .18; out = ctx.createGain(); out.connect(c); c.connect(ctx.destination);
      mG = ctx.createGain(); sG = ctx.createGain(); aG = ctx.createGain(); aG.gain.value = 0; mG.connect(out); aG.connect(out); const sc = ctx.createDynamicsCompressor(); sc.threshold.value = -16; sc.knee.value = 10; sc.ratio.value = 3.5; sc.attack.value = .002; sc.release.value = .12; sG.connect(sc); sc.connect(out);
      send = ctx.createGain(); send.gain.value = .18; rev = ctx.createConvolver(); rev.normalize = false; send.connect(rev); rev.connect(sG); this.room('hall'); this.vol(vm, vs);
      if (raw.sfx) { sfxBuf = await ctx.decodeAudioData(raw.sfx); const d = sfxBuf.getChannelData(0), n = Math.min(d.length, sfxBuf.sampleRate * .45); let p = 0, pi = 0; for (let i = 0; i < n; i++) if (Math.abs(d[i]) > p) { p = Math.abs(d[i]); pi = i; } sfxOff = pi / sfxBuf.sampleRate - sfxMap.mark; }
      if (Music.want) { const w = Music.want; Music.want = null; Music.cur = null; Music.play(w); } if (Amb.want) { const w = Amb.want; Amb.want = Amb.cur = null; Amb.play(w); }
    } catch (e) { console.warn('audio unlock', e); ctx = null; }
  },
  room(k) { if (this.rk === k) return; this.rk = k; if (!ctx) return; rev.buffer = makeRoom(k); send.gain.setTargetAtTime(ROOM[k][2], ctx.currentTime, .1); },
  vol(m, s) { vm = m; vs = s; if (!ctx) return; mG.gain.setTargetAtTime(m * m * .95, ctx.currentTime, .05); sG.gain.setTargetAtTime(s * s * 1.15, ctx.currentTime, .05); aG.gain.setTargetAtTime(s * s * .9, ctx.currentTime, .05); },
  suspend(v) { if (!ctx) return; v ? ctx.suspend() : ctx.resume(); }, get ready() { return !!sfxBuf; },
};

// 帶 vox 的曲子：第一軌伴奏、第二軌歌聲。歌聲三種模式：0 隨戰況、1 全程、2 只要伴奏
export const Music = {
  cur: null, want: null, nodes: null, it: .3, dk: 1, vm: 0, von: false,
  gain(i, v) { return i ? v ? +(this.vm === 1 || this.vm === 0 && this.von) : this.it : v ? .82 + .18 * this.it : 1; },
  mix(tc) { if (this.nodes && ctx) this.nodes.s.forEach((s, i) => s.gn.gain.setTargetAtTime(this.gain(i, this.nodes.vox), ctx.currentTime, tc)); },
  voice(m) { m = m === 1 || m === 2 ? m : 0; if (m === this.vm) return; this.vm = m; this.mix(.12); },
  calm() { this.it = .3; this.von = false; }, // 新的一夜從伴奏開始
  async load(name) { if (bufs[name]) return bufs[name]; const I = info[name]; const a = await Promise.all(I.files.map(async f => { const k = f.replace('.mp3', ''); const r = raw[k] || await get('audio/' + f); raw[k] = null; return ctx.decodeAudioData(r); })); for (const k in bufs) if (k !== name && k !== 'boss' && k !== this.cur && k !== 'title') delete bufs[k]; return bufs[name] = a; },
  async play(name, fade = 1.0) {
    if (this.cur === name) return; this.cur = name; if (!ctx || !info || !info[name]) { this.want = name; return; } let b; try { b = await this.load(name); } catch (e) { console.warn(e); return; } if (this.cur !== name) return; const t = ctx.currentTime, old = this.nodes; if (old) { old.g.gain.cancelScheduledValues(t); old.g.gain.setTargetAtTime(0, t, fade * .3); old.s.forEach(s => s.stop(t + fade * 1.6)); }
    const I = info[name], g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(this.dk, t, name === 'boss' ? .05 : fade * .35); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; const pg = ctx.createGain(); g.connect(lp); lp.connect(pg); pg.connect(mG); const st = b.map((bf, i) => { const s = ctx.createBufferSource(); s.buffer = bf; s.playbackRate.value = I.rate || 1; const q = ctx.createGain(); q.gain.value = this.gain(i, I.vox); s.connect(q); q.connect(g); if (I.loop) { s.loop = true; s.loopStart = I.pre + (I.ls || 0); s.loopEnd = s.loopStart + I.len; } s.start(t + .06, I.pre); s.gn = q; return s; }); this.nodes = { g, lp, pg, s: st, vox: I.vox };
  },
  stop(f = .8) { this.cur = null; this.want = null; if (this.nodes && ctx) { const t = ctx.currentTime; this.nodes.g.gain.setTargetAtTime(0, t, f * .3); this.nodes.s.forEach(s => s.stop(t + f * 2)); } this.nodes = null; },
  duck(v) { this.dk = v; if (this.nodes && ctx) this.nodes.g.gain.setTargetAtTime(v, ctx.currentTime, .12); },
  punch(d, rel = .35) { if (!this.nodes || !ctx) return; const g = this.nodes.pg.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1 - d, t, .012); g.setTargetAtTime(1, t + .10, rel); }, // 重擊瞬間讓出空間
  muffle(v) { if (this.nodes && ctx) this.nodes.lp.frequency.setTargetAtTime(v ? 620 : 20000, ctx.currentTime, .10); },
  intensity(v) { v = clamp(v, 0, 1); this.it = v; if (v > .6) this.von = true; else if (v < .42) this.von = false; this.mix(.9); }, // 升溫才開口，明顯冷卻才收聲，避免忽有忽無
};
// 環境音：風、蟲鳴、浪
export const Amb = {
  cur: null, want: null, n: null,
  async play(name, vol = .55) { if (this.cur === name) return; this.cur = name; if (!ctx || !info) { this.want = name; return; } const old = this.n, t = ctx.currentTime; if (old) { old.g.gain.setTargetAtTime(0, t, .5); old.s.stop(t + 2.5); this.n = null; } if (!name || !info[name]) return; try { const I = info[name], b = bufs['_' + name] || (bufs['_' + name] = await ctx.decodeAudioData(await get('audio/' + I.files[0]))); if (this.cur !== name) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; s.loopStart = I.pre; s.loopEnd = I.pre + I.len; g.gain.value = 0; g.gain.setTargetAtTime(vol, ctx.currentTime, 1.2); s.connect(g); g.connect(aG); s.start(0, I.pre); this.n = { s, g }; } catch (e) { console.warn(e); } },
};

const last = {}, lv = {}; let live = 0; const WET = { step: 0, step2: 0, step3: 0, hover: 0, roll: 0 }, HEAVY = { ulthit: [.75, .9], slam: [.45, .4], bossdie: [.6, .9], cutin: [.5, .5], ultgo: [.4, .4], boom: [.10, .2], hurt: [.35, .3] };
export const Sfx = {
  ear: { x: 0, z: 0 }, // 聆聽位置（主角）
  play(name, o = {}) {
    if (!sfxBuf || !ctx || ctx.state !== 'running') return; const t = ctx.currentTime, gap = o.gap ?? .045; if (!sfxMap.map[name] || last[name] && t - last[name] < gap) return; if (live > 48 && (o.vol ?? 1) < .5) return; last[name] = t;
    let key = name; const n = sfxMap.vars?.[name]; if (n) { let i = Math.random() * n | 0; if (i === lv[name]) i = (i + 1) % n; lv[name] = i; key = name + (i ? i + 1 : ''); } const m = sfxMap.map[key];
    const s = ctx.createBufferSource(); s.buffer = sfxBuf; const r = (o.rate || 1) * (1 + (Math.random() - .5) * .05); s.playbackRate.value = r; const g = ctx.createGain(); let v = o.vol ?? 1, node = g; s.connect(g);
    if (o.x !== undefined) { const dx = o.x - this.ear.x, dz = (o.z ?? this.ear.z) - this.ear.z, d = Math.hypot(dx, dz); v *= 1 / (1 + Math.max(0, d - 3) * .11); if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(dx / 11, -.8, .8); g.connect(p); node = p; } }
    g.gain.value = v; node.connect(sG); if (WET[name] === undefined) node.connect(send); live++; s.onended = () => { live--; }; s.start(t, Math.max(0, m[0] + sfxOff), m[1]); const h = HEAVY[name]; if (h && v > .3) Music.punch(h[0] * Math.min(1, v), h[1]);
  },
};
