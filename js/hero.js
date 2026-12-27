// 人形角色：SDF 身體、髮束、和服與武器，加上 IK 姿勢動畫
import * as THREE from 'three';
import { buildSoft, bodyRig, B, AL, HS } from './body.js';
import { lookOf, palette } from './looks.js';
import { modelGeo, colors } from './model.js';
import { toonSet, toonMesh } from './shaders.js';
import { paintFace, paintCloth, FACE_XF } from './face.js';
import { clamp, lerp, TAU, PI, ease, smooth } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), D = PI / 180;
export { B };
const NB = 19;

// ───── 姿勢 ─────
const F = ['hp', 'hr', 'sr', 'cr', 'nr', 'rh', 're', 'lh', 'le', 'bd', 'be', 'ld', 'lb', 'rf', 'lf', 'ft', 'kn'], O = Object.fromEntries(F.map((k, i) => [k, i * 3])), NP = F.length * 3;
const base = { hp: [0, 0, 0], hr: [0, 0, 0], sr: [0, 0, 0], cr: [0, 0, 0], nr: [0, 0, 0], rh: [-.10, -.40, .07], re: [-.5, -.5, -.7], lh: [.10, -.40, .06], le: [.5, -.5, -.7], bd: [-.25, -.80, -.55], be: [0, -.5, .8], ld: [.25, -.7, .5], lb: [0, .5, .8], rf: [-.085, .075, -.03], lf: [.085, .075, .05], ft: [0, 0, 0], kn: [.12, 0, 0] };
const mk = o => { const a = new Float32Array(NP); for (const k of F) a.set(o[k] || base[k], O[k]); return a; }, set = (a, k, x, y, z) => { const o = O[k]; a[o] = x; a[o + 1] = y; a[o + 2] = z; }, addp = (a, k, x, y, z) => { const o = O[k]; a[o] += x; a[o + 1] += y; a[o + 2] += z; }, mix = (a, b, t) => { if (t <= 0) return; for (let i = 0; i < NP; i++) a[i] += (b[i] - a[i]) * t; };
const POSE = {
  dash: mk({ hp: [0, -.20, .05], hr: [.75, 0, 0], cr: [.10, .25, 0], nr: [-.62, -.2, 0], rh: [-.26, -.24, -.24], lh: [.24, -.22, -.26], bd: [-.35, .10, -.95], be: [0, -1, 0], ld: [.35, .1, -.95], rf: [-.08, .12, -.42], lf: [.08, .20, .26], ft: [.9, -.2, 0] }),
  ult0: mk({ hp: [0, -.14, 0], hr: [.10, -.5, 0], cr: [.08, -.45, 0], nr: [.05, .85, 0], rh: [.05, -.30, .18], lh: [-.02, -.28, .22], re: [-.8, -.5, 0], le: [.8, -.5, 0], bd: [-.75, .10, -.66], be: [0, -1, .1], ld: [.75, .1, -.66], rf: [-.20, .075, -.20], lf: [.17, .075, .20], ft: [.15, 0, 0], kn: [.3, 0, 0] }),
  ult1: mk({ hp: [0, -.20, .10], hr: [.22, .55, 0], cr: [.08, .55, 0], nr: [-.1, -.85, 0], rh: [.10, -.05, .38], lh: [.30, -.10, -.22], bd: [.55, .20, .82], be: [.8, 0, -.5], ld: [.5, .1, -.8], rf: [-.12, .075, -.34], lf: [.15, .075, .30], ft: [.5, 0, 0], kn: [.25, 0, 0] }),
  raise: mk({ hp: [0, .02, 0], hr: [-.05, 0, 0], cr: [-.10, 0, 0], nr: [-.18, 0, 0], rh: [-.05, .30, .20], lh: [.05, .28, .22], re: [-1, .1, .1], le: [1, .1, .1], bd: [0, 1, .05], be: [0, 0, 1], ld: [0, 1, .1], rf: [-.12, .075, -.05], lf: [.12, .075, .06] }),
  dead: mk({ hp: [0, -.46, -.04], hr: [.35, 0, 0], sr: [.2, 0, 0], cr: [.35, 0, 0], nr: [.55, 0, .1], rh: [-.02, -.20, .30], lh: [.12, -.40, .08], bd: [.02, -1, .05], be: [0, 0, 1], ld: [.2, -1, .1], rf: [-.10, .10, -.34], lf: [.11, .075, .22], ft: [1.1, 0, 0], kn: [.15, 0, 0] }),
  win: mk({ hr: [0, .25, 0], cr: [-.06, .12, 0], nr: [-.16, -.2, .04], rh: [-.17, -.16, .22], lh: [.15, -.34, .10], re: [-.8, -.6, -.2], bd: [-.35, .86, -.42], be: [0, .4, .9], ld: [.3, -.8, .2], rf: [-.09, .075, -.03], lf: [.10, .075, .06] }),
  title: mk({ hr: [0, .10, 0], cr: [-.03, .06, 0], nr: [-.05, .0, 0], rh: [-.17, -.385, .03], lh: [.13, -.40, .03], bd: [-.38, -.88, .20], be: [.2, 0, 1], ld: [.35, -.9, .2], rf: [-.10, .075, -.05], lf: [.09, .075, .05] }),
};

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), eu = new THREE.Euler(), m4 = new THREE.Matrix4(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), v6 = V(), bx = V(), by = V(), bz = V();
const basis = (d, u, out) => { bx.copy(d).normalize(); by.copy(u).addScaledVector(bx, -u.dot(bx)); if (by.lengthSq() < 1e-6) by.set(bx.y, -bx.x, .1); by.normalize(); bz.crossVectors(bx, by); return out.setFromRotationMatrix(m4.makeBasis(bx, by, bz)); };

export class Actor {
  constructor(id, model, o = {}) {
    const sp = this.sp = lookOf(id, o.skin); this.id = id; this.skin = o.skin || ''; this.model = model; this.scale = o.scale ?? 1; const pal = this.pal = palette(sp), bd = bodyRig(sp); this.J = bd.J; this.sw = bd.sw; bd.geo = modelGeo(model, pal); bd.ropes = model.ropes;
    this.faces = {}; const face = this.getFace('normal'), cloth = paintCloth(sp), xf = new THREE.Vector4(FACE_XF[0] * HS, bd.chin + FACE_XF[1] * HS, 1 / (FACE_XF[2] * HS), 1 / (FACE_XF[2] * HS));
    this.set = toonSet({ face, faceXf: xf, cloth, outline: o.outline ?? 1.7, selfLit: 1, double: false }); this.soft = buildSoft(sp, bd, pal);
    this.bones = Array.from({ length: NB }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); const inv = this.bones.map(() => new THREE.Matrix4()), J = bd.J, ax = Math.cos(AL), ay = -Math.sin(AL);
    const at = (i, x, y, z) => inv[i].makeTranslation(-x, -y, -z); at(0, ...J.hips); at(1, ...J.spine); at(2, ...J.chest); at(3, ...J.neck); at(4, ...J.head);
    for (const [s, a, b, c] of [[1, 5, 6, 7], [-1, 8, 9, 10]]) { at(a, s * J.sw, J.sh, 0); at(b, s * (J.sw + ax * J.ua), J.sh + ay * J.ua, 0); at(c, s * (J.sw + ax * (J.ua + J.fa)), J.sh + ay * (J.ua + J.fa), 0); } for (const [s, a, b, c] of [[1, 11, 12, 13], [-1, 14, 15, 16]]) { at(a, s * J.hipX, J.hipY, 0); at(b, s * (J.hipX + .008), J.knee, .004); at(c, s * (J.hipX + .010), J.ankle, -.008); }
    this.inv = inv; this.skel = new THREE.Skeleton(this.bones, inv); this.mats = inv.map(() => new THREE.Matrix4());
    const mk2 = (g, sk) => toonMesh(g, this.set, { skeleton: sk, hero: 1 }); this.root = new THREE.Group(); this.body = mk2(bd.geo, this.skel); this.cloth = mk2(this.soft.geo); this.root.add(this.body, this.cloth); if (!o.boss) for (const g of [this.body, this.cloth]) { g.main.renderOrder = 23; g.line.renderOrder = 22; } for (const m of [this.set.main, this.set.outline]) { m.transparent = !o.boss; m.blending = THREE.NoBlending; }
    // 綁定方向
    this.bq = {}; for (const s of [1, -1]) { this.bq['a' + s] = basis(V(s * ax, ay, 0), V(-s * Math.sin(AL), -Math.cos(AL), 0), new THREE.Quaternion()).invert(); } this.bq.t = basis(V(0, -1, .01), V(0, 0, 1), new THREE.Quaternion()).invert(); this.bq.w = basis(V(0, 1, 0), V(0, 0, 1), new THREE.Quaternion()).invert();
    this.pose = mk({}); this.tgt = mk({}); this.phase = 0; this.t = 0; this.atk = 0; this.atkSide = 1; this.atkT = 9; this.atkDur = .3; this.Q = Array.from({ length: NB }, () => new THREE.Quaternion()); this.Pp = Array.from({ length: NB }, () => V()); this.wind = new THREE.Vector4(1, 0, .4, 1); this.tip = V(); this.grip = V(); this.headPos = V(); this.lookYaw = 0; this.blink = 2; this.expr = 'normal'; this.vis = 1; this.lean = 0;
    this.cols = Array.from({ length: 6 }, () => new Float32Array(7)); CR.forEach((r, i) => { this.cols[i][6] = r; });
  }
  // 換裝：模型共用，只換色票、布料貼圖與臉
  setSkin(k) { k = k || ''; if (k === this.skin) return; if (this.freed) this.wake(); this.skin = k; const sp = this.sp = lookOf(this.id, k), pal = this.pal = palette(sp); const a = this.body.main.geometry.attributes.color; a.array.set(colors(this.model, pal)); a.needsUpdate = true; this.soft.tint(pal); for (const q in this.faces) this.faces[q].dispose(); this.faces = {}; this.set.u.uFace.value = this.getFace(this.expr); this.set.u.uCloth.value.dispose(); this.set.u.uCloth.value = paintCloth(sp); if (this.gh) for (const g of this.gh) { g.set.u.uFace.value = this.getFace('normal'); g.set.u.uCloth.value = this.set.u.uCloth.value; } }
  // 細節層級：近看用完整模型，戰鬥遠景用精簡索引
  lod(i) { const g = this.body.main.geometry, L = g.lods; if (L) { const x = L[Math.min(i, L.length - 1)]; if (g.index !== x) g.setIndex(x); } }
  getFace(k) { return this.faces[k] || (this.faces[k] = paintFace(this.sp, k)); }
  setExpr(k) { if (this.expr !== k) { this.expr = k; this.set.u.uFace.value = this.getFace(k); } }
  attack(side, dur = .3) { this.atkT = 0; this.atkN = ((this.atkN || 0) + 1) % 4; this.atkSide = side ?? -this.atkSide; this.atkDur = dur; }
  // 沒上場的角色釋放貼圖（臉與布料各約 16～20 MB），上場前重畫；手機同時載入六位角色才不會吃光記憶體
  free() { if (this.freed) return; this.freed = true; const drop = t => { t.dispose(); if (t.image) t.image.width = t.image.height = 1; }; for (const q in this.faces) drop(this.faces[q]); this.faces = {}; drop(this.set.u.uCloth.value); }
  wake() { if (!this.freed) return; this.freed = false; this.set.u.uFace.value = this.getFace(this.expr || 'normal'); this.set.u.uCloth.value = paintCloth(this.sp); if (this.gh) for (const g of this.gh) { g.set.u.uFace.value = this.getFace('normal'); g.set.u.uCloth.value = this.set.u.uCloth.value; } }
  show(v) { if (v) this.wake(); this.root.visible = v; if (!v && this.gh) for (const g of this.gh) g.on(false); }
  // 殘影：複製當下的骨架與布料頂點，單色剪影淡出
  ghost(col, life = .3) {
    if (this.noGhost) return;
    if (!this.gh) { this.gh = []; this.gi = 0; for (let i = 0; i < 5; i++) { const set = toonSet({ face: this.getFace('normal'), faceXf: this.set.u.uFaceXf.value, cloth: this.set.u.uCloth.value, selfLit: 1 }), bones = this.bones.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }), sk = new THREE.Skeleton(bones, this.inv), cg = new THREE.BufferGeometry(); for (const k in this.soft.geo.attributes) cg.setAttribute(k, k === 'position' ? this.soft.geo.attributes[k].clone() : this.soft.geo.attributes[k]); cg.setIndex(this.soft.geo.index); const a = new THREE.SkinnedMesh(this.body.main.geometry, set.main), b = new THREE.Mesh(cg, set.main); a.bind(sk, new THREE.Matrix4()); for (const m of [a, b]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 21; m.layers.enable(2); this.root.add(m); } this.gh.push({ a, b, set, bones, t: 9, life: 1, on: v => { a.visible = b.visible = v; } }); } }
    const g = this.gh[this.gi = (this.gi + 1) % this.gh.length]; this.bones.forEach((b, i) => g.bones[i].matrixWorld.copy(b.matrixWorld)); const p = g.b.geometry.attributes.position; p.array.set(this.soft.ap.array); p.needsUpdate = true; g.t = 0; g.life = life; g.set.u.uFlashCol.value.copy(col).multiplyScalar(1.15); g.set.u.uFlash.value = 1; g.on(true);
  }
  ghosts(dt) { if (this.gh) for (const g of this.gh) if (g.t < g.life) { g.t += dt; const k = g.t / g.life; g.set.u.uAlpha.value = .72 * (1 - k); g.set.u.uDissolve.value = k * .8; if (k >= 1) g.on(false); } }

  // st: {x,y,z,yaw,sp(0..1),mode,modeW,wind,run}
  update(dt, st, time) {
    this.t += dt; this.ghosts(dt); const T = this.tgt, t = this.t, J = this.J, sp = st.sp || 0; T.set(BASE);
    // 待機呼吸
    const br = Math.sin(t * 2.1), rl = this.sp.f; addp(T, 'hp', 0, -.014 + br * .005, 0); addp(T, 'cr', -.02 + br * .018, .06, 0); addp(T, 'rh', 0, br * .006, 0); addp(T, 'lh', 0, br * .006, 0); addp(T, 'nr', br * -.012, Math.sin(t * .7) * .10, Math.sin(t * .5) * .02);
    if (this.sp.weapon === 'spear') { set(T, 'rh', -.16, -.30, .12); set(T, 'bd', .12, .96, .1); set(T, 'be', 0, 0, 1); } if (this.sp.weapon === 'gohei') { set(T, 'rh', -.12, -.24, .20); set(T, 'bd', -.12, .95, .18); set(T, 'be', 0, 0, 1); set(T, 'lh', .02, -.26, .20); }
    // 跑步
    if (sp > .01) {
      this.phase += dt * (st.run ?? 1) * 13.2; const p = this.phase, R = this.R || (this.R = mk({})); R.set(BASE); const c = Math.cos(p), s = Math.sin(p), sr = .34;
      set(R, 'rf', -.055, .085 + .23 * Math.max(0, s), -sr * c - .04); set(R, 'lf', .055, .085 + .23 * Math.max(0, -s), sr * c - .04); set(R, 'ft', .15 + .75 * Math.max(0, Math.sin(p + .9)), .15 + .75 * Math.max(0, Math.sin(p + .9 + PI)), 0);
      set(R, 'hp', 0, -.065 + .030 * Math.cos(p * 2 + .6), 0); set(R, 'hr', .34, -.14 * c, .03 * s); set(R, 'cr', .08, .30 * c, -.03 * s); set(R, 'nr', -.30, -.16 * c, 0);
      if (this.sp.weapon === 'gohei') { set(R, 'rh', -.18, -.26, -.04); set(R, 'bd', -.35, .62, -.7); } else if (this.sp.weapon === 'spear') { set(R, 'rh', -.17, -.33, -.12); set(R, 'bd', -.25, -.28, .93); set(R, 'be', 0, 1, 0); } else { set(R, 'rh', -.23, -.24, -.27 + .03 * s); set(R, 'bd', -.42, .02, -.90); set(R, 'be', 0, -1, 0); }
      if (this.sp.weapon === 'dual') { set(R, 'lh', .23, -.24, -.27 - .03 * s); set(R, 'ld', .42, .02, -.90); set(R, 'lb', 0, -1, 0); } else set(R, 'lh', .17, -.27 + .05 * Math.abs(c), .05 - .22 * c); set(R, 're', -.7, -.1, -.7); set(R, 'le', .7, -.3, -.7); mix(T, R, sp);
    } else this.phase = 0;
    // 攻擊
    this.atkT += dt; if (this.atkT < this.atkDur + .16) {
      const a = clamp(this.atkT / this.atkDur), w = 1 - smooth(this.atkDur, this.atkDur + .16, this.atkT), k = this.sp.weapon, S = this.atkSide, A = this.A || (this.A = mk({})); A.set(T);
      if (k === 'spear') { const e = ease.outExpo(a), z = lerp(-.28, .30, e) * (a < 1 ? 1 : 1); set(A, 'rh', -.10, -.16, z); set(A, 'lh', .02 - .08, -.14, lerp(.10, .36, e)); set(A, 're', -1, 0, -.3); set(A, 'bd', .06, .02, 1); set(A, 'be', S, 0, 0); addp(A, 'cr', .10, lerp(-.7, .55, e), 0); addp(A, 'hr', .12, 0, 0); }
      else if (k === 'gohei') { const e = ease.outBack(a); set(A, 'rh', lerp(-.25, .05, e), lerp(.18, -.04, e), lerp(.02, .36, e)); set(A, 'lh', .10, -.10, .30); set(A, 'bd', lerp(-.6, .15, e), lerp(.8, .55, e), lerp(-.4, .85, e)); addp(A, 'cr', lerp(-.12, .16, e), lerp(-.35, .2, e), 0); }
      else {
        const e = ease.outQuint(a), an = lerp(-2.15, 1.55, e) * S - .1, r = .40, tl = [0, .75, -.55, .35][this.atkN || 0], sn = Math.sin(an) * S; set(A, 'rh', Math.sin(an) * r * .92 + .10, -.10 + .14 * Math.cos(an * .8) * (1 - a) + tl * sn * .30, Math.cos(an) * r * .95); set(A, 're', -.7, -.8, -.2); const la = an + .30 * S; set(A, 'bd', Math.sin(la), .16 - .3 * a + tl * Math.sin(la) * S * .8, Math.cos(la)); set(A, 'be', Math.cos(la) * S, tl * .5, -Math.sin(la) * S); addp(A, 'cr', .10 + Math.abs(tl) * .10 * e, an * .34, tl * .16 * S * (1 - e)); addp(A, 'hr', .07, an * .14, 0); if (sp < .3) { addp(A, 'hp', .03 * S * e, -.07 * e, .05 * e); addp(A, 'rf', -.05, 0, -.13 * e); addp(A, 'lf', .05, 0, .17 * e); addp(A, 'nr', 0, -an * .22, 0); }
        if (k === 'dual') { const a2 = lerp(2.15, -1.4, ease.outQuint(clamp(a * 1.3 - .25))) * S; set(A, 'lh', Math.sin(a2) * r * .92 - .1, -.06, Math.cos(a2) * r * .95); set(A, 'ld', Math.sin(a2), .1, Math.cos(a2)); set(A, 'lb', -Math.cos(a2) * S, 0, Math.sin(a2) * S); } else set(A, 'lh', .22, -.20, -.16);
      }
      mix(T, A, w);
    }
    let snap = 18; if (st.mode && POSE[st.mode]) { const w = st.modeW ?? 1; mix(T, POSE[st.mode], w); if (st.mode === 'title' || st.mode === 'win') { const g = Math.sin(t * .8); addp(T, 'nr', .02 * g, .05 * Math.sin(t * .43), 0); addp(T, 'cr', .015 * br, 0, 0); addp(T, 'hp', .006 * g, .004 * br, 0); } snap = st.snap ?? 16; }
    if (st.look) { addp(T, 'nr', st.look[0], st.look[1], 0); addp(T, 'cr', 0, st.look[1] * .25, 0); }
    if (this.atkT < this.atkDur + .1) snap = 60; const kk = 1 - Math.exp(-snap * dt), P = this.pose; for (let i = 0; i < NP; i++) P[i] += (T[i] - P[i]) * (this.init ? kk : 1); this.init = 1;
    this.solve(st, dt, time);
    // 眨眼
    if (!st.expr) { this.blink -= dt; this.setExpr(this.blink < 0 ? 'closed' : 'normal'); if (this.blink < -.11) this.blink = 1.6 + Math.random() * 3.4; } else this.setExpr(st.expr);
  }
  solve(st, dt, time) {
    const P = this.pose, J = this.J, Q = this.Q, X = this.Pp, eq = (k, out) => out.setFromEuler(eu.set(P[O[k]], P[O[k] + 1], P[O[k] + 2], 'YXZ')), vec = (k, out) => out.set(P[O[k]], P[O[k] + 1], P[O[k] + 2]), of = (i, p, dx, dy, dz) => X[i].set(dx, dy, dz).applyQuaternion(Q[p]).add(X[p]);
    X[0].set(J.hips[0] + P[O.hp], J.hips[1] + P[O.hp + 1], P[O.hp + 2]); eq('hr', Q[0]); of(1, 0, 0, J.spine[1] - J.hips[1], 0); Q[1].copy(Q[0]).multiply(eq('sr', q1)); of(2, 1, 0, J.chest[1] - J.spine[1], 0); Q[2].copy(Q[1]).multiply(eq('cr', q1)); of(3, 2, 0, J.neck[1] - J.chest[1], -.005);
    eq('nr', q1); q2.identity().slerp(q1, .4); Q[3].copy(Q[2]).multiply(q2); of(4, 3, 0, J.head[1] - J.neck[1], .005); Q[4].copy(Q[2]).multiply(q1);
    const ik = (S, T, L1, L2, pole, bi, i, Eo) => { v4.subVectors(T, S); let d = v4.length(); const mx = (L1 + L2) * .995; if (d > mx) { v4.multiplyScalar(mx / d); T.copy(S).add(v4); d = mx; } if (d < .06) { d = .06; } v4.divideScalar(v4.length() || 1); const a = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)); v5.copy(pole).addScaledVector(v4, -pole.dot(v4)).normalize(); Eo.copy(S).addScaledVector(v4, Math.cos(a) * L1).addScaledVector(v5, Math.sin(a) * L1); return v5; };
    for (const [s, a, hk, ek] of [[1, 5, 'lh', 'le'], [-1, 8, 'rh', 're']]) {
      of(a, 2, s * J.sw, J.sh - J.chest[1], 0); const Tg = vec(hk, v1).multiplyScalar((J.ua + J.fa) / .447).applyQuaternion(Q[2]).add(X[a]); vec(ek, v2).applyQuaternion(Q[2]); const E = X[a + 1], bp = ik(X[a], Tg, J.ua, J.fa, v2, 0, a, E); v6.copy(bp);
      v3.subVectors(E, X[a]); basis(v3, v6, Q[a]).multiply(this.bq['a' + s]); X[a + 2].copy(Tg); v3.subVectors(Tg, E); basis(v3, v6, Q[a + 1]).multiply(this.bq['a' + s]); Q[a + 2].copy(Q[a + 1]);
    }
    for (const [s, a, fk, fi] of [[1, 11, 'lf', 1], [-1, 14, 'rf', 0]]) {
      of(a, 0, s * J.hipX, J.hipY - J.hips[1], 0); const Tg = vec(fk, v1); v2.set(s * P[O.kn] + Math.sin(P[O.hr + 1] * .5) * .5, 0, 1); const E = X[a + 1], bp = ik(X[a], Tg, J.hipY - J.knee, J.knee - J.ankle, v2, 0, a, E); v6.copy(bp);
      v3.subVectors(E, X[a]); basis(v3, v6, Q[a]).multiply(this.bq.t); v3.subVectors(Tg, E); X[a + 2].copy(Tg); basis(v3, v6, Q[a + 1]).multiply(this.bq.t); Q[a + 2].setFromEuler(eu.set(P[O.ft + fi], P[O.hr + 1] * .4, 0, 'YXZ'));
    }
    vec('bd', v1); vec('be', v2); basis(v1, v2, Q[17]).multiply(this.bq.w); v3.set(0, -.012, .012).applyQuaternion(Q[10]); X[17].copy(X[10]).addScaledVector(v4.subVectors(X[10], X[9]).normalize(), .058); vec('ld', v1); vec('lb', v2); basis(v1, v2, Q[18]).multiply(this.bq.w); X[18].copy(X[7]).addScaledVector(v4.subVectors(X[7], X[6]).normalize(), .058);
    q3.setFromEuler(eu.set(0, st.yaw || 0, 0)); if (st.roll) q3.multiply(q1.setFromEuler(eu.set(st.roll, 0, 0))); const sc = this.scale; v1.set(st.x, st.y || 0, st.z); v2.set(sc, sc, sc);
    for (let i = 0; i < NB; i++) { const m = this.bones[i].matrixWorld; X[i].multiplyScalar(sc).applyQuaternion(q3).add(v1); q1.copy(q3).multiply(Q[i]); m.compose(X[i], q1, v2); this.mats[i].multiplyMatrices(m, this.inv[i]); }
    const c = this.cols, pt = (o, k, i) => { o[k] = X[i].x; o[k + 1] = X[i].y; o[k + 2] = X[i].z; }; pt(c[0], 0, 11); pt(c[0], 3, 12); pt(c[1], 0, 12); pt(c[1], 3, 13); pt(c[2], 0, 14); pt(c[2], 3, 15); pt(c[3], 0, 15); pt(c[3], 3, 16); pt(c[4], 0, 0); pt(c[4], 3, 2); pt(c[5], 0, 2); pt(c[5], 3, 2); if (sc !== 1) for (let i = 0; i < 6; i++) c[i][6] = CR[i] * sc;
    if (dt > .04 && this.lx !== undefined) this.soft.shift((st.x - this.lx) * (1 - .04 / dt), (st.z - this.lz) * (1 - .04 / dt)); this.lx = st.x; this.lz = st.z; const w = st.wind || this.wind; this.soft.update(dt, this.mats, w, time ?? this.t, c, sc);
    const wl = { katana: 1.06, odachi: 1.36, spear: 1.16, dual: .52, gohei: .7 }[this.sp.weapon]; this.tip.set(0, wl, -.05).applyMatrix4(this.bones[17].matrixWorld); this.grip.set(0, wl * .35, 0).applyMatrix4(this.bones[17].matrixWorld); this.headPos.copy(X[4]);
  }
}
const BASE = mk({});
const CR = [.076, .060, .076, .060, .108, .1];
