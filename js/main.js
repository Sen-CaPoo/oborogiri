// 進入點：載入、場景切換、主迴圈、自動畫質
import * as THREE from 'three';
import { R, initRender, renderFrame, cam, renderLayer, snapshot, RT, resize, QUALITY, addLight } from './render.js';
import { U } from './shaders.js';
import { Actor } from './hero.js';
import { loadModel, modelGeo } from './model.js';
import { World, STAGES, pathX } from './world.js';
import { Horde, YK, YOKAI, frameOf } from './yokai.js';
import { FX, CLUT } from './vfx.js';
import { G } from './game.js';
import { UI } from './ui.js';
import { HEROES, WID, PID, STAGE_SND, STAGE_NAME, BOSSES } from './data.js';
import { ORACLE, RELIC, RESO, PREP, MUT, COMBO } from './arsenal.js';
import './ui2.js';
import { Gallery } from './gallery.js';
import { prepBoss, BAKED } from './bossgeo.js';
import { makeBoss } from './bosses.js';
import { Save } from './save.js';
import { Input } from './input.js';
import { AudioSys, Music, Sfx, Amb } from './audio.js';
import { paintFace } from './face.js';
import { cutin, drawCutin } from './ults.js';
import { drawSpikes } from './weapons.js';
import { icon } from './icons.js';
import { clamp, lerp, damp, nextFrame, ease, rand } from './util.js';

const FXM = ['dragon', 'ship', 'phx', 'phxl', 'phxr', 'mirror', 'magatama', 'tsurugi', 'onihand', 'taiko', 'bangasa']; // 神器合技的物件模型
const $ = id => document.getElementById(id), actors = {}, models = {}; let world = null, last = 0, time = 0, wt = 0, fail = 0;
const App = window.__app = {
  state: 'boot', hero: 'akane', G, R, FX, UI, Save, Music,
  actor(id) { if (!actors[id]) { actors[id] = new Actor(id, models[id], { scale: 1.22, skin: Save.d.skin?.[id] }); actors[id].noGhost = !FX.lv.gh; R.scene.add(actors[id].root); } return actors[id]; },
  useHero(id) { for (const k in actors) { actors[k].show(k === id); if (k !== id) actors[k].free(); } const a = this.actor(id); a.show(true); a.soft.fresh = true; a.set.u.uAlpha.value = 1; a.set.u.uAccent.value.w = 0; a.set.u.uFlash.value = 0; this.hero = id; G.actor = a; },
  useWorld(i, force) { if (world && world.si === i && !force) return; if (world) world.dispose(); world = G.world = new World(i); world.update(0, 0, 0); },
  get speed() { const v = Save.d.opt.spd; return v === 2 || v === 3 || v === 4 ? v : 1; }, setSpeed(v) { Save.d.opt.spd = v; Save.write(); },
  quality() { const q = Save.d.opt.q; R.dyn = 1; R.setQ(q >= 0 ? q : this.autoQ); this.at = 0; FX.partMul = R.q.parts; }, applyOpt() { const o = Save.d.opt; AudioSys.vol(o.music, o.sfx); Music.voice(o.voc); this.applyClut(); this.quality(); if (UI.e) UI.speedBtn(); },
  get clut() { const v = Save.d.opt.fxl; return v >= 0 && v < CLUT.length ? v : 1; }, setClut(v) { Save.d.opt.fxl = v; this.applyClut(); Save.write(); }, applyClut() { const L = FX.lv = CLUT[this.clut]; cam.shakeOpt = Save.d.opt.shake * L.sh; R.fx.soft = L.fl; for (const k in actors) actors[k].noGhost = !L.gh; if (UI.e) UI.clutBtn(); },
  scene(k) { this.state = k; FX.ultK = 0; FX.foe = 0; FX.play = false; Input.on = k === 'run'; this.view = 0; const x = R.fx; Object.assign(x, { impact: 0, impactInv: 0, flash: 0, hurt: 0, desat: 0, frost: 0, speed: 0, radial: 0, bars: 0 }); U.uDark.value = 0; cutin.t = -1; if (k !== 'run') { FX.clear(); G.on = false; G.boss = null; if (G.oboroActor) R.scene.remove(G.oboroActor.root); for (const c of R.scene.children) if (c.userData.boss) c.visible = false; G.horde.begin(); G.horde.end(); world.setCine(true); x.tilt = 0; x.ray = .75; x.vig = .5; cam.cine = 1; world.setDawn(0); world.skyU.uMoonDir.value.set(.12, .26, -1).normalize(); } else { x.tilt = .5; x.ray = 0; x.vig = .55; world.setCine(false); } },
  toTitle() { const s = Save.d.last.hero; if (Gallery.on) Gallery.close(); this.useWorld(0, this.cleared); this.cleared = false; this.useHero(Save.d.heroes[s] ? s : 'akane'); this.scene('title'); UI.hud(false); UI.title(); Music.play('title', 1.6); AudioSys.room('hall'); Amb.play('amb0', .35); Music.muffle(false); Music.duck(1); },
  toWard() { this.useWorld(0); world.clearing(HX, HZ, 14); this.cleared = true; this.scene('view'); Gallery.open(this, HX, HZ); }, wear(id) { this.actor(id).setSkin(Save.d.skin[id]); }, portrait(id) { portrait(id); }, toMap() { UI.map(); }, toSelect(t) { this.useWorld(t.stage); this.scene('select'); this.previewHero(t.hero || Save.d.last.hero, 1); UI.select(t); }, previewHero(id, q) { this.useHero(id); this.swapT = 0; if (!q) { const a = G.actor; a.attack(1, .34); FX.add('gnd', { type: 1, pal: HEROES[id].el, x: HX, z: HZ, s: 2, life: 1, e1: 1, e2: 1 }); FX.burst(8, 18, HX, .3, HZ, 2.4, HEROES[id].el, { s: .16, g: 1, up: 2, life: .9 }); } }, previewStage(i) { this.useWorld(i); this.scene('select'); },
  startRun(o) { UI.screen(null); this.useWorld(o.stage, world.q !== R.qi); world.q = R.qi; this.useHero(o.hero); this.scene('run'); G.save = Save.d; G.paid = false; G.paidK = 0; G.paidT = 0; G.done = false; G.un = null; G.bossCried = false; if (G.boss) { G.boss.ctl.dispose(); G.boss = null; } if (G.corpseBoss) { G.corpseBoss.c.dispose(); G.corpseBoss = null; } G.start(o); G.actor.soft.fresh = true; UI.modal = null; UI.setNav([]); UI.hud(true); { const q = STAGE_SND[o.stage]; Music.calm(); Music.play(q[0]); AudioSys.room(q[2]); Amb.play(q[1], .5); } prepStage(); Music.duck(1); Music.muffle(false); this.saveT = 12; R.fx.fade = 1; this.unpause(); if (!Save.d.tut) { Save.d.tut = 1; setTimeout(() => UI.tip(Input.touch ? '在畫面任意處拖曳來移動，武器會自動攻擊' : '用 WASD 或方向鍵移動，武器會自動攻擊', 5200), 900); setTimeout(() => UI.tip(Input.touch ? '點「閃」可以穿過妖怪' : '空白鍵閃避，閃避時不會受傷', 4600), 7600); setTimeout(() => UI.tip('撿起妖怪留下的魂玉，累積經驗升級', 4600), 14000); } },
  resume(r) { this.startRun({ hero: r.hero, stage: r.stage, depth: r.depth, kind: r.kind, mut: r.mut, prep: r.prep, day: r.day, resume: r }); }, unpause() { last = performance.now(); Input.dash = false; },
  quitRun(save) { if (save) { Save.putRun(G.snapshot() || Save.getRun()); Save.write(); } if (G.boss) { G.boss.ctl.dispose(); G.boss = null; } if (G.corpseBoss) { G.corpseBoss.c.dispose(); G.corpseBoss = null; } dropWarm(); G.on = false; UI.closeModal(); this.toTitle(); },
};
let warmB = []; const dropWarm = () => { for (const c of warmB) c.dispose(); warmB = []; };
const prepStage = () => { const ids = [...new Set(G.SD.bosses.map(b => b[1]))]; // 開局黑幕時先把本關頭目畫過一次（模型、貼圖、著色器），材質留到下一局，登場才不會卡頓
  UI.warmText(ids, App.hero); dropWarm(); const P = G.P, show = v => { for (const c of warmB) if (c.rig) c.rig.m.visible = v; else c.act.show(v); }; for (const id of ids) { const c = makeBoss(id, G, { id, x: P.x, z: P.z, y: 0, yaw: 0, flash: 0, hp: 1, mhp: 1 }); warmB.push(c); c.draw(.016, time); }
  let n = 0; const f = () => { R.fx.fade = 1; if (++n < 4) return requestAnimationFrame(f); if (!G.boss) show(false); }; show(true); requestAnimationFrame(f);
};
const HX = pathX(2) + .2, HZ = 2, tv = new THREE.Vector3(), w4 = new THREE.Vector4(1.7, .1, .5, 1.1);

function menuView(dt) { // 標題與選角的運鏡
  const t = App.view += dt, a = G.actor, sel = App.state === 'select', asp = R.w / R.h, port = asp < 1; let yaw, look; const s = Math.sin(t * .16);
  if (sel) { yaw = .32; const k = port ? 1 : 0; cam.cPos.set(HX - (port ? 0 : .95) + s * .12, port ? 1.15 : 1.12, HZ + (port ? 6.4 : 4.1)); cam.cLook.set(HX - (port ? 0 : 1.0), port ? .35 : 1.12, HZ - .4); cam.cFov = 34; look = [-.05, -.18]; }
  else { yaw = 2.62; const e = ease.outCubic(clamp(t / 5)); cam.cPos.set(HX + (port ? .7 : 1.55) + s * .22 + (1 - e) * 1.4, .72 + .10 * Math.sin(t * .11) + (1 - e) * 1.6, HZ + (port ? 5.6 : 4.2) + (1 - e) * 2.2); cam.cLook.set(HX - (port ? .1 : 1.15), port ? 2.0 : 1.72, HZ - 2.4); cam.cFov = 44; look = [-.12, -.62]; }
  R.fx.raySrc.copy(world.skyU.uMoonDir.value).multiplyScalar(150).add(tv.set(HX, 0, HZ)); a.update(dt, { x: HX, z: HZ, yaw, sp: 0, mode: 'title', wind: w4, look }, time); world.update(dt, HX, HZ); addLight(HX + .6, HZ + 1, new THREE.Color('#ffc890'), 4, .35); if (Math.random() < dt * 9) FX.p(1, HX + rand(-4, 4), rand(.1, .6), HZ + rand(-5, 1.5), rand(.2, .8), rand(.3, .9), rand(-.2, .2), rand(2, 4), rand(.018, .04), 0, FX.pc.holy[2], { m: 2 }); cam.cine = 1; cam.update(dt, tv.set(HX, 0, HZ), time); G.horde.begin(); G.horde.end();
}

const state = () => App.state;
let acc = 0, fc = 0;
function autoRes(ms) { // 依實際畫格時間調整解析度；連降四次仍沒變快，代表瓶頸是螢幕更新率或處理器，還原畫質不再降
  if (document.hidden || ms > 200) return; acc += ms; if (++fc < 50) return; const m = acc / fc; acc = 0; fc = 0; App.ms = m; App.at = (App.at || 0) + 1; if (App.at < 2) return;
  if (App.cap && m < App.cap * 1.2) return; App.cap = 0; const set = v => { R.dyn = v; resize(); App.at = 0; };
  if (m > 21) {
    if (!App.tryN || m < App.tryM * .94) { App.tryN = 0; App.tryM = m; App.tryD = R.dyn; }
    if (App.tryN >= 4) { App.cap = App.tryM; App.tryN = 0; set(App.tryD); }
    else if (R.dyn > .5) { App.tryN++; set(Math.max(.5, R.dyn * .87)); }
    else if (Save.d.opt.q < 0 && R.qi > 0) { App.tryN = 0; App.autoQ = R.qi - 1; R.dyn = .8; R.setQ(App.autoQ); FX.partMul = R.q.parts; App.at = 0; }
  } else { App.tryN = 0; if (m < 12.5 && R.dyn < 1) set(Math.min(1, R.dyn * 1.08)); }
}
export function frame(now) {
  const rdt = Math.min(.05, Math.max(.001, (now - last) / 1000)); autoRes(now - last); last = now; if (document.hidden) return; Input.poll(); time += rdt; let fdt = rdt, sdt = rdt;
  if (App.state === 'run') { const paused = !!UI.modal; fdt = sdt = 0; let gdt = 0;
    // 倍速：每個畫面多跑幾次同樣長度的模擬步驟，碰撞與傷害和 1 倍速一致；頭目登場、奧義特寫、開啟寶珠與結算演出維持原速
    if (!paused) for (let i = 0; i < App.speed && !UI.modal && (!i || (G.mode === 'play' && !G.opening) || (G.mode === 'ult' && G.uStage === 2)); i++) { G.step(rdt); if (UI.modal) break; gdt += G.dt; sdt += rdt; fdt += G.mode === 'play' ? rdt * (G.stopT > 0 ? .06 : G.ts) : G.mode === 'ult' ? rdt * (G.uStage < 2 ? 1 : .8) : G.mode === 'dying' ? rdt * .35 : rdt; }
    if (UI.modal) fdt = sdt = 0; else G.dt = gdt; wt += fdt; drawSpikes(fdt); G.draw(UI.modal ? 0 : rdt, wt, sdt); if (!paused) UI.tick(); R.fx.fade = Math.max(0, R.fx.fade - rdt * 1.6); if (!paused && G.mode === 'play') { App.saveT -= rdt; if (App.saveT <= 0) { App.saveT = 15; Save.putRun(G.snapshot()); Save.write(); const n = G.foes.length; Music.intensity(clamp(.25 + n / 150 + G.time / 900 + (G.boss ? .3 : 0))); } if (G.combo !== App.cb) { App.cb = G.combo; if ((G.combo & 31) === 0) Music.intensity(clamp(.3 + G.foes.length / 140 + G.time / 900)); } } }
  else { wt += rdt; if (state() === 'view') Gallery.tick(rdt, time, world); else menuView(rdt); R.fx.fade = Math.max(0, R.fx.fade - rdt * 1.2); }
  FX.update(fdt); renderFrame(fdt, wt); if (cutin.t >= 0) drawCutin(G, time);
}
function loop(now) { requestAnimationFrame(loop); try { frame(now); fail = 0; } catch (e) { if (!fail++) console.error(e); if (fail > 90) throw e; } }

async function boot() {
  const bar = $('bp'), txt = $('bt'), st = (k, t) => { bar.style.strokeDashoffset = 528 * (1 - k); if (t) txt.textContent = t; }; const step = async (k, t) => { st(k, t); await nextFrame(); }; await step(.03, '正在點亮月光'); Save.load(); if (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) paintFace.res = 1024; App.autoQ = (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 2 && innerWidth < 1200)) ? 1 : (navigator.hardwareConcurrency || 4) >= 8 ? 2 : 1; const fonts = Promise.all([document.fonts.load('80px "Dela Gothic One"', '0123456789+!會心閃避'), document.fonts.load('80px "Yuji Boku"', '朧斬東青龍南朱雀西白虎北玄武中黃麟木火土金水祓急令爆大吉百鬼夜行之章稀世寶珠現生命防禦攻擊祝福散去狂瀾神諭降臨共鳴亂舞繪卷器印鍛刀覺今宵異變逢魔試煉大吉連升兩級寶匣現世威附身鳳凰涅槃招鬼現強敵包圍引魂還加護發動第二形態業火開屏月蝕醒御守成就圖鑑設定暫停等絢適清簡願甲乙丙極黃泉合技璧衣裝鑑賞' + Object.values(STAGE_NAME).join('') + Object.values(BOSSES).map(b => b.name).join('') + [ORACLE, RELIC, RESO, PREP, MUT, COMBO].flatMap(o => Object.values(o).map(q => q.n + (q.g || ''))).join('') + Object.values(HEROES).map(h => h.name + h.ult).join('')), document.fonts.load('20px "Shippori Antique B1"', '出陣繼續夜行神社加護百鬼圖鑑成就設定')]).catch(() => { }); const audio = AudioSys.preload(), bossMdl = BAKED.map(id => prepBoss(id)), fxG = {}, fxM = FXM.map(id => loadModel('fx_' + id).then(m => { fxG[id] = modelGeo(m); }).catch(e => console.warn(e))), mdl = Object.keys(HEROES).map(id => loadModel('hero_' + id).then(m => { models[id] = m; }));
  try { initRender($('gl'), Save.d.opt.q >= 0 ? Save.d.opt.q : App.autoQ); } catch (e) { console.error(e); txt.textContent = '這個瀏覽器無法啟用 WebGL2，遊戲無法繪製。請改用新版 Chrome、Edge、Firefox 或 Safari，並確認硬體加速已開啟。'; return; }
  if (Save.d.opt.q < 0) { const g = R.renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'), n = x ? String(g.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; if (/SwiftShader|llvmpipe|Basic Render/i.test(n)) App.autoQ = 0; else if (/Intel|Iris|UHD|Radeon\(TM\) Graphics|Radeon Graphics|Vega \d|Mali|Adreno|PowerVR/i.test(n)) App.autoQ = Math.min(App.autoQ, 1); if (App.autoQ !== R.qi) R.setQ(App.autoQ); }
  FX.partMul = R.q.parts; await step(.14, '正在鋪設參道'); G.horde = new Horde(); G.input = Input; G.models = models; App.useWorld(0); world.q = R.qi; await step(.26, '等待筆墨'); await Promise.race([fonts, new Promise(r => setTimeout(r, 6000))]); await Promise.all(fxM); FX.init({ geos: fxG, brush: '"Yuji Boku","Noto Serif TC",serif', num: '"Dela Gothic One",sans-serif' }); G.save = Save.d;
  let i = 0; for await (const id of G.horde.load()) { i++; await step(.30 + .22 * i / YK.length, `喚醒${YOKAI[id].name}`); } const hs = Object.keys(HEROES); for (i = 0; i < hs.length; i++) { await step(.54 + .28 * i / hs.length, `${HEROES[hs[i]].name}正在整裝`); await mdl[i]; App.actor(hs[i]); } await Promise.all(bossMdl); await step(.84, '繪製立繪'); UI.init(G, App); portraits(); await step(.90, '調弦'); await Promise.race([audio, new Promise(r => setTimeout(r, 15000))]); [...WID].forEach(k => icon('w', k)); PID.forEach(k => icon('p', k));
  App.applyOpt(); Input.init($('gl')); App.useHero('akane'); App.scene('title'); last = performance.now(); warm(); Save.onCloud = () => { G.save = Save.d; App.applyOpt(); for (const id in HEROES) { const k = Save.d.skin[id] || ''; if (App.actor(id).skin !== k) { App.wear(id); portrait(id); App.useHero(App.hero); } } if (UI.cur?.id === 'title') UI.title(); }; Save.connect(); st(1, '月已升起'); const go = $('go'); go.hidden = false; go.focus(); $('bt').hidden = true; const start = async () => { go.disabled = true; await AudioSys.unlock(); Sfx.play('bell', { vol: .7 }); $('boot').classList.add('off'); setTimeout(() => $('boot').remove(), 950); App.toTitle(); }; go.addEventListener('click', start, { once: true }); requestAnimationFrame(loop); window.__ready = true;
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (App.state === 'run') { Save.putRun(G.snapshot(), true); if (!UI.modal && G.mode === 'play') UI.pause(); } AudioSys.suspend(true); } else { last = performance.now(); AudioSys.suspend(false); } }); addEventListener('pagehide', () => { if (App.state === 'run') Save.putRun(G.snapshot()); }); $('gl').addEventListener('webglcontextlost', e => { e.preventDefault(); Save.putRun(G.snapshot()); location.reload(); });
}
function warm() { // 預先編譯著色器，避免開戰時卡頓
  for (const k in FX.L) FX.L[k].m.visible = true; for (const k in FX.shots) FX.shots[k].m.visible = true; FX.rib.m.visible = FX.num.m.visible = true; for (const k in G.horde.types) for (const m of G.horde.types[k].ms) m.visible = true; for (const k in actors) actors[k].show(true); try { R.renderer.compile(R.scene, R.camera); } catch (e) { console.warn(e); } App.useHero('akane');
}
const wear = new THREE.Vector4(), plain = f => { const fz = U.uFogP.value.z, dk = U.uDark.value, lm = wear.copy(U.uLightXf.value); U.uFogP.value.z = 0; U.uDark.value = 0; U.uLightXf.value.set(999, 999, 1, 1); f(); U.uFogP.value.z = fz; U.uDark.value = dk; U.uLightXf.value.copy(lm); };
function portrait(id) { // 立繪：直接拍目前穿著的 3D 模型
  const c = new THREE.PerspectiveCamera(24, 5 / 6, .1, 50), rt = RT(300, 360, { depthBuffer: true, samples: 4 }); plain(() => { const a = App.actor(id); for (const k in actors) actors[k].show(k === id); a.lod(0); a.soft.fresh = true; for (let i = 0; i < 26; i++) a.update(.033, { x: 0, z: 0, yaw: .28, sp: 0, mode: 'title', wind: w4, expr: 'normal', look: [0, -.1] }, i * .033); const h = a.headPos; c.position.set(h.x + .35, h.y + .20, h.z + 1.95); c.lookAt(h.x + .02, h.y + .13, h.z); c.updateProjectionMatrix(); renderLayer(c, rt, 3); const s = snapshot(rt, 1.12), o = document.createElement('canvas'); o.width = 200; o.height = 240; const g = o.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 240); gr.addColorStop(0, '#1a1836'); gr.addColorStop(1, HEROES[id].col); g.fillStyle = gr; g.fillRect(0, 0, 200, 240); g.drawImage(s, 0, 0, 200, 240); UI.portraits[id] = o.toDataURL('image/jpeg', .9); a.soft.fresh = true; }); rt.dispose();
}
function portraits() { // 立繪與圖鑑縮圖
  for (const id in HEROES) portrait(id); const fz = U.uFogP.value.z, lm = U.uLightXf.value.clone(); U.uFogP.value.z = 0; U.uDark.value = 0; U.uLightXf.value.set(999, 999, 1, 1);
  const r2 = RT(200, 200, { depthBuffer: true, samples: 4 }), c2 = new THREE.PerspectiveCamera(26, 1, .1, 50); for (const id of YK) { G.horde.begin(); const h = YOKAI[id].h; G.horde.push(id, 0, 0, 0, .5, 1, frameOf(.12, -1), 0, 0, 1, 1, 1, 0); G.horde.end(); const t = G.horde.types[id]; t.ms[0].layers.enable(5); t.ms[1].layers.enable(5); c2.position.set(0, h * .9, h * 2.75); c2.lookAt(0, h * .52, 0); c2.updateProjectionMatrix(); renderLayer(c2, r2, 5); UI.foeImgs[id] = snapshot(r2, 1.2).toDataURL('image/png'); }
  G.horde.begin(); G.horde.end(); U.uFogP.value.z = fz; U.uLightXf.value.copy(lm); r2.dispose();
}
window.__step = (dt, n = 1, draw = false) => { for (let i = 0; i < n; i++) { if (G.on && !UI.modal) G.step(dt); if (!draw) { FX.list.length > 300 && FX.clear(); } } };
boot().catch(e => { console.error(e); $('bt').textContent = '載入時發生錯誤：' + e.message; });
