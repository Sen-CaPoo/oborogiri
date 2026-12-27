// 衣裝與鑑賞：拖曳旋轉、滾輪或雙指縮放，檢視祓刃師、妖怪、頭目與神器合技的模型；衣裝也在這裡購買與更換
import * as THREE from 'three';
import { UI, el, $, $$, col } from './ui.js';
import { HEROES, BOSSES, STAGE_NAME } from './data.js';
import { SKINS } from './looks.js';
import { YOKAI, YK, frameOf } from './yokai.js';
import { makeBoss } from './bosses.js';
import { FX } from './vfx.js';
import { R, cam, addLight } from './render.js';
import { Sfx } from './audio.js';
import { Save } from './save.js';
import { fmtNum, clamp, damp, PI, lerp } from './util.js';

const n2 = v => v.toLocaleString(), V = new THREE.Vector4(1.4, .1, .5, 1), warm = new THREE.Color('#ffc890'), cool = new THREE.Color('#9fb8ff'), tv = new THREE.Vector3();
// 神器合技的物件：[名稱, 模型, 大小, 中心高, 旋轉補償, 說明]
const ITEMS = { dragon: ['蒼龍', .95, 1.25, '蒼龍昇天、水龍波'], phx: ['不死鳥', .85, 1.35, '不死火鳥'], ship: ['寶船', .72, .45, '寶船入港'], onihand: ['鬼王之手', .95, .35, '鬼王號令、大江山鬼宴'], tsurugi: ['草薙劍', 1.0, 1.35, '天孫降臨'], mirror: ['八咫鏡', 1.5, 1.35, '千眼鏡陣、天孫降臨'], magatama: ['八尺瓊勾玉', 1.9, 1.35, '天孫降臨'], taiko: ['雷神太鼓', 1.7, 1.35, '風神雷神、大江山鬼宴'], bangasa: ['番傘', 1.2, 1.2, '百傘天河'] };
const POSE = { hero: [['idle', '靜立'], ['run', '疾走'], ['atk', '揮斬'], ['ult', '奧義'], ['win', '收刀']], foe: [['idle', '行走'], ['atk', '攻擊']], boss: [], item: [] };

export const Gallery = {
  on: false, X: 0, Z: 0,
  open(app, x, z) { Object.assign(this, { on: true, app, X: x, Z: z, tab: this.tab || 'hero', id: this.id || { hero: Save.d.last.hero, foe: 'kooni', boss: 'oniking', item: 'dragon' }, yaw: .35, pitch: .06, zoom: 1, vy: 0, vp: .06, vz: 1, t: 0, pose: 'idle', at: 0, spin: 1 }); if (!HEROES[this.id.hero]) this.id.hero = 'akane'; this.skin = Save.d.skin[this.id.hero] || ''; this.build(); this.pick(); },
  close() { this.on = false; this.drop(); for (const h in HEROES) this.app.wear(h); },
  drop() { if (this.boss) { this.boss.dispose(); this.boss = null; } },
  pick() { this.drop(); const h = this.id.hero; if (this.tab === 'hero') { this.app.useHero(h); this.app.actor(h).setSkin(this.skin); } else for (const k in HEROES) this.app.actor(k).show(false); if (this.tab === 'boss') { const f = this.f = { id: this.id.boss, x: this.X, z: this.Z, y: 0, yaw: 0, flash: 0, hp: 1, mhp: 1, hide: false }; this.boss = makeBoss(this.id.boss, this.app.G, f); this.boss.showing = true; this.boss.fade = 0; } this.pose = 'idle'; this.at = 0; this.info(); },

  // ───── 介面 ─────
  build() {
    const n = this.n = UI.screen(`<section class="scr" id="ward" style="padding:0"><div class="gvd" aria-label="拖曳旋轉模型"></div><div class="l"><div class="top" style="margin:0"><button class="btn" data-back>返回</button><h2>衣裝與鑑賞</h2><span class="coin"></span></div><div class="tabs">${[['hero', '祓刃師'], ['foe', '妖怪'], ['boss', '頭目'], ['item', '神器']].map(q => `<button data-t="${q[0]}">${q[1]}</button>`).join('')}</div><div class="pk"></div><div class="gi panel"></div></div><div class="gz"><button class="btn" data-z="1" aria-label="拉近">＋</button><button class="btn" data-z="-1" aria-label="拉遠">－</button></div><p class="gh">拖曳旋轉，${document.body.classList.contains('touch') ? '雙指' : '滾輪'}縮放</p></section>`);
    UI.bt(n, '[data-back]', () => { this.close(); this.app.toTitle(); }, 'back'); UI.bt(n, '[data-t]', b => { this.tab = b.dataset.t; this.zoom = 1; this.pitch = .06; this.pick(); }); UI.bt(n, '[data-z]', b => { this.zoom = clamp(this.zoom * (b.dataset.z > 0 ? .8 : 1.25), .32, 1.5); }, 'hover');
    const d = $('.gvd', n), P = new Map(); let pd = 0; d.addEventListener('pointerdown', e => { P.set(e.pointerId, [e.clientX, e.clientY]); try { d.setPointerCapture(e.pointerId); } catch { } this.spin = 0; $('.gh', n).style.opacity = 0; e.preventDefault(); });
    d.addEventListener('pointermove', e => { const q = P.get(e.pointerId); if (!q) return; if (P.size > 1) { q[0] = e.clientX; q[1] = e.clientY; const [a, b] = [...P.values()], D = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pd) this.zoom = clamp(this.zoom * pd / D, .32, 1.5); pd = D; return; } this.yaw -= (e.clientX - q[0]) * .0085; this.pitch = clamp(this.pitch + (e.clientY - q[1]) * .005, -.12, 1.25); q[0] = e.clientX; q[1] = e.clientY; }); const up = e => { P.delete(e.pointerId); pd = 0; }; d.addEventListener('pointerup', up); d.addEventListener('pointercancel', up); d.addEventListener('wheel', e => { e.preventDefault(); this.zoom = clamp(this.zoom * Math.exp(e.deltaY * .0012), .32, 1.5); }, { passive: false });
  },
  info() {
    const n = this.n, d = Save.d, T = this.tab, id = this.id[T], K = $('.pk', n), I = $('.gi', n); $('.coin', n).textContent = fmtNum(d.gold); $$('[data-t]', n).forEach(b => b.classList.toggle('on', b.dataset.t === T));
    const list = T === 'hero' ? Object.keys(HEROES) : T === 'foe' ? YK : T === 'boss' ? Object.keys(BOSSES) : Object.keys(ITEMS), known = k => T === 'foe' || T === 'boss' ? d.seenF[k] : 1;
    K.className = 'pk ' + (T === 'hero' ? 'hs' : T === 'foe' ? 'fs' : 'ts'); K.innerHTML = list.map(k => { const on = k === id ? 'on' : ''; return T === 'hero' ? `<button data-p="${k}" class="${on} ${d.heroes[k] ? '' : 'lk'}" aria-label="${HEROES[k].name}" style="--c:${HEROES[k].col};background-image:url(${UI.portraits[k] || ''})"></button>` : T === 'foe' ? `<button data-p="${k}" class="${on} ${known(k) ? '' : 'lk'}" aria-label="${YOKAI[k].name}" style="background-image:url(${UI.foeImgs[k] || ''})"></button>` : `<button data-p="${k}" class="${on}">${T === 'boss' ? (known(k) ? BOSSES[k].name : '？？？') : ITEMS[k][0]}</button>`; }).join('');
    const pose = POSE[T].length ? `<div class="dp">${POSE[T].map(q => `<button data-o="${q[0]}" class="${this.pose === q[0] ? 'on' : ''}">${q[1]}</button>`).join('')}</div>` : ''; let h = '';
    if (T === 'hero') { const H = HEROES[id], own = d.heroes[id], S = SKINS[id] || {}, cur = d.skin[id] || '', has = k => !k || d.skins[id + ':' + k], card = (k, q) => `<button class="card sk ${this.skin === k ? 'done' : ''}" data-k="${k}"><i class="sw">${(k ? [q.cloth.haori[0][0], q.cloth.haori.at(-1)[0], q.cloth.trim] : ['#fff2', H.col, '#fff6']).map(c => `<u style="background:${c}"></u>`).join('')}</i><div class="ct"><h3>${q.n}</h3><span class="c ${has(k) ? 't' : q.c ? '' : 'y'}">${cur === k ? '穿著中' : has(k) ? '已擁有' : q.c ? n2(q.c) : '黃泉獎勵'}</span></div><p>${has(k) || q.c ? q.d : `在「黃泉」通過「${STAGE_NAME[q.y]}」取得`}</p></button>`, sk = this.skin, sq = S[sk]; h = `<div class="hn" style="--el:${H.col}"><em>${H.title}</em><h2>${H.name}</h2></div>${pose}<div class="skl">${card('', { n: '原裝', d: '初次踏入夜色時的裝束' })}${Object.keys(S).map(k => card(k, S[k])).join('')}</div>`; h += own ? `<button class="btn pri" data-w ${cur === sk || (!has(sk) && (!sq.c || d.gold < sq.c)) ? 'disabled' : ''}>${cur === sk ? '穿著中' : has(sk) ? '換上這套' : sq.c ? `以 ${n2(sq.c)} 銅錢購買` : '通過黃泉後取得'}</button>` : '<p class="note">解鎖這位祓刃師後就能換裝。</p>'; }
    if (T === 'foe') { const c = d.seenF[id] || 0; h = `<div class="hn"><h2>${c ? YOKAI[id].name : '？？？'}</h2></div>${pose}<p class="note">${c ? `已祓除 ${n2(c)} 隻` : '尚未遭遇'}</p>`; } if (T === 'boss') { const c = d.seenF[id] || 0, B = BOSSES[id]; h = `<div class="hn" style="--el:${B.col}"><em>${c ? B.sub : '尚未遭遇'}</em><h2>${c ? B.name : '？？？'}</h2></div><p class="note">${c ? `擊敗 ${n2(c)} 次` : ''}</p>`; } if (T === 'item') h = `<div class="hn"><h2>${ITEMS[id][0]}</h2></div><p class="note">登場於「${ITEMS[id][3]}」</p>`;
    const y = I.scrollTop; I.innerHTML = h; I.scrollTop = y; UI.bt(n, '[data-p]', b => { this.id[T] = b.dataset.p; if (T === 'hero') this.skin = d.skin[b.dataset.p] || ''; this.zoom = Math.max(this.zoom, .8); this.pick(); }); UI.bt(I, '[data-o]', b => { this.pose = b.dataset.o; this.at = 0; this.info(); }); UI.bt(I, '[data-k]', b => { this.skin = b.dataset.k; this.app.actor(id).setSkin(this.skin); this.sparkle(); this.info(); });
    UI.bt(I, '[data-w]', () => { const k = this.skin, q = SKINS[id]?.[k]; if (k && !d.skins[id + ':' + k]) { if (!q.c || d.gold < q.c) return; d.gold -= q.c; d.skins[id + ':' + k] = 1; UI.checkAch(); Sfx.play('fanfare', { vol: .7 }); } d.skin[id] = k; Save.write(); Sfx.play('pick', { vol: .8 }); this.sparkle(); this.app.portrait(id); this.app.useHero(id); this.info(); }); UI.setNav($$('button:not([disabled])', n), -1);
  },
  sparkle() { const H = HEROES[this.id.hero]; FX.add('gnd', { type: 1, pal: H.el, x: this.X, z: this.Z, s: 2, life: 1, e1: 1, e2: 1, keep: 1 }); FX.foe = 1; FX.burst(8, 18, this.X, .3, this.Z, 2.4, H.el, { s: .16, g: 1, up: 2, life: .9 }); FX.foe = 0; },

  // ───── 每個畫面 ─────
  tick(dt, time, world, stage) {
    const T = this.tab, id = this.id[T], X = this.X, Z = this.Z, G = this.app.G, H = G.horde; this.t += dt; this.at += dt; if (this.spin) this.yaw += dt * .22; this.vy = damp(this.vy, this.yaw, 12, dt); this.vp = damp(this.vp, this.pitch, 12, dt); this.vz = damp(this.vz, this.zoom, 9, dt); let hgt = 2.35, rad = 5.0; H.begin();
    if (T === 'hero') { const a = this.app.actor(id), p = this.pose; if (p === 'atk') { if (this.at > .85) { this.at = 0; a.attack(-(this.sd = -(this.sd || 1)), .30); } } const u = p === 'ult' ? (this.at % 3.2 < 1.6 ? 'ult0' : 'ult1') : p === 'win' ? 'win' : p === 'run' || p === 'atk' ? null : 'title'; a.lod(0); a.update(dt, { x: X, z: Z, yaw: 0, sp: p === 'run' ? 1 : 0, run: 1.05, mode: u, expr: p === 'ult' || p === 'atk' ? 'fierce' : p === 'win' ? 'smile' : null, wind: p === 'run' ? tw.set(.2, .1, -4.2, 1) : V, look: p === 'idle' ? [0, -.04] : undefined }, time); }
    if (T === 'foe') { const h = YOKAI[id].h, s = 2 / Math.max(1, h * .62) * .72; hgt = h * s * 1.08; rad = hgt * 2.15; const at = this.pose === 'atk' ? (this.at % 1.5) / .75 : -1; H.push(id, X, 0, Z, 0, s, frameOf(this.t * .9, at >= 0 && at < 1 ? at : -1), 0, 0, 1, 1, 1, 0); }
    if (T === 'boss') { const b = this.boss; hgt = Math.max(2.8, (this.f.h || 3.6) * (id === 'gasha' ? 1.25 : 1.02)); rad = hgt * (id === 'jorogumo' ? 3.1 : id === 'kurama' ? 2.9 : 2.5); this.f.yaw = 0; b.body?.(H, dt, 0); b.draw?.(dt, time); }
    if (T === 'item') { const [, s, y] = ITEMS[id], b = .06 * Math.sin(this.t * 1.6); hgt = 2.6; rad = 5.2; FX.foe = 1; if (id === 'phx') { const w = Math.sin(this.t * 4.6) * .42 + .12; FX.shot('phx', X, y + b, Z, 0, s); FX.shot('phxl', X, y + b, Z, 0, s, 0, w); FX.shot('phxr', X, y + b, Z, 0, s, 0, -w); } else FX.shot(id, X, id === 'onihand' ? .02 : y + b + (id === 'tsurugi' ? 1 : 0), Z, 0, s, id === 'tsurugi' ? PI / 2 : id === 'ship' ? .03 * Math.sin(this.t * 1.3) : 0, id === 'ship' ? .04 * Math.sin(this.t * 1.7) : 0); FX.foe = 0; }
    H.end(); const asp = R.w / R.h, port = asp < 1, fv = 30, tn = Math.tan(fv * PI / 360), D = rad * this.vz * (port ? (T === 'boss' ? (id === 'oboro' ? 1.4 : 2) : T === 'item' && id === 'ship' ? 1.75 : 1.35) : 1), cy = hgt * lerp(.5, .72, clamp(1.05 - this.vz)), yw = this.vy, cp = Math.cos(this.vp), sp = Math.sin(this.vp), ox = port ? 0 : -.27 * D * tn * asp * 2 * .9, oy = port ? -.42 * D * tn : 0, rx = Math.cos(yw) * ox, rz = -Math.sin(yw) * ox;
    cam.cPos.set(X + Math.sin(yw) * cp * D + rx, Math.max(.12, cy + sp * D + oy), Z + Math.cos(yw) * cp * D + rz); cam.cLook.set(X + rx, cy + oy, Z + rz); cam.cFov = fv; cam.cine = 1; cam.update(dt, tv.set(X, 0, Z), time); world.update(dt, X, Z); addLight(X + Math.sin(yw + .7) * 1.8, Z + Math.cos(yw + .7) * 1.8, warm, 5, .5); addLight(X - Math.sin(yw + .4) * 2, Z - Math.cos(yw + .4) * 2, cool, 4, .35); void stage;
  },
};
const tw = new THREE.Vector4(); void col;
UI.ward = function () { this.app.toWard(); };
