// 存檔：本機即時寫入＋登入 Claude 時同步到雲端（每位玩家私有）＋存檔碼匯出入
const KEY = 'oborogiri.save.v1', RKEY = 'oborogiri.run.v1', SKEY = 'oborogiri.sync.v1'; // SKEY：這台裝置上次與雲端一致時的存檔時間
const blank = () => ({ v: 1, at: 0, gold: 0, kills: 0, runs: 0, playT: 0, bestLv: 0, bestCombo: 0, bestDepth: -1, ults: 0, evos: 0, bless: {}, heroes: { akane: 1 }, clear: [0, 0, 0, 0, 0, 0], forge: {}, mast: {}, rel: {}, up: {}, relSeed: 0, eq: [], seal: {}, resoSeen: {}, oraSeen: {}, comboSeen: {}, sets: [[], [], []], setI: 0, skin: {}, skins: {}, vow: 0, fevers: 0, rush: 0, rushT: 0, day: 0, dailyN: 0, news: 0, depthClear: {}, heroClear: {}, bestTime: {}, seenW: {}, seenP: {}, seenF: {}, evoSeen: {}, ach: {}, last: { hero: 'akane', stage: 0, depth: 0 }, opt: { music: .7, sfx: .8, shake: 1, q: -1, num: 1, spd: 1, fxl: 1, voc: 0 }, tut: 0 });
const merge = s => { const b = blank(); if (!s || typeof s !== 'object') return b; const o = { ...b, ...s }; for (const k of ['bless', 'heroes', 'depthClear', 'heroClear', 'bestTime', 'seenW', 'seenP', 'seenF', 'evoSeen', 'ach', 'last', 'opt', 'forge', 'mast', 'rel', 'up', 'seal', 'resoSeen', 'oraSeen', 'comboSeen', 'skin', 'skins']) o[k] = { ...b[k], ...(s[k] || {}) }; o.eq = Array.isArray(s.eq) ? s.eq.slice(0, 7) : []; o.sets = [0, 1, 2].map(i => (Array.isArray(s.sets?.[i]) ? s.sets[i].slice(0, 7) : [])); o.setI = [0, 1, 2].includes(s.setI) ? s.setI : 0; if (!o.sets[o.setI].length) o.sets[o.setI] = [...o.eq]; o.clear = [0, 1, 2, 3, 4, 5].map(i => +(s.clear?.[i] || 0)); for (const k of ['gold', 'kills', 'runs', 'playT', 'bestLv', 'bestCombo', 'ults', 'evos', 'fevers', 'rush', 'rushT', 'day', 'dailyN', 'news', 'relSeed', 'vow']) o[k] = Number.isFinite(+o[k]) ? +o[k] : 0; return o; };
// 兩台裝置都有新進度時合併：數字取大、解鎖取聯集
const join = (a, b) => { const o = merge(a), n = merge(b); for (const k of ['gold', 'kills', 'runs', 'playT', 'bestLv', 'bestCombo', 'bestDepth', 'ults', 'evos', 'tut', 'tut2', 'fevers', 'rush', 'day', 'dailyN', 'news', 'relSeed', 'vow']) o[k] = Math.max(+o[k] || 0, +n[k] || 0) || o[k]; for (const k of ['bless', 'heroes', 'depthClear', 'heroClear', 'bestTime', 'seenW', 'seenP', 'seenF', 'evoSeen', 'ach', 'forge', 'mast', 'rel', 'up', 'resoSeen', 'oraSeen', 'comboSeen', 'skins']) for (const q in n[k]) o[k][q] = Math.max(+o[k][q] || 0, +n[k][q] || 0); o.clear = o.clear.map((v, i) => Math.max(v, n.clear[i])); for (const q in n.seal) o.seal[q] = (o.seal[q] || 0) | n.seal[q]; o.rushT = Math.min(o.rushT || 1e9, n.rushT || 1e9); if (o.rushT > 1e8) o.rushT = 0; o.eq = n.eq.length ? n.eq : o.eq; o.sets = n.sets; o.setI = n.setI; o.skin = n.skin; o.last = n.last; o.opt = n.opt; o.at = Date.now(); return o; };
// 原地更新，讓已經拿著 Save.d 的畫面看到新內容
const put = (d, s) => { for (const k in d) if (!(k in s)) delete d[k]; for (const k in s) { const v = s[k], o = d[k]; if (v === o) continue; if (v && o && typeof v === 'object' && typeof o === 'object' && !Array.isArray(v)) put(o, v); else d[k] = v; } };
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch { } } };
const parse = t => { try { return JSON.parse(t); } catch { return null; } };
const sum = s => { let h = 7; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h.toString(36); };

export const Save = {
  d: blank(), status: 'local', cloud: null, doc: null, busy: false, dirty: false, onStatus: null, onCloud: null,
  runTouched: false,
  load() { this.d = merge(parse(ls.get(KEY))); return this.d; },
  write() { this.d.at = Date.now(); this.local = ls.set(KEY, JSON.stringify(this.d)); this.dirty = true; this.push(); },
  // 雲端：data/users/<id> 只有本人讀得到
  async connect() {
    try {
      const c = window.claude; if (!c?.use) return; const [db, user] = await Promise.all([c.use('db'), c.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return;
      const doc = db.collection('data/users/' + id).doc('save'); let s = await doc.get(); if (s.metadata?.fromCache) { await new Promise(r => setTimeout(r, 4000)); s = await doc.get(); if (s.metadata?.fromCache) return; } // 沒讀到伺服器上的最新內容，就不寫雲端
      if (s.exists) {
        const v = s.data(), r = parse(v.json); if (r && r.v === 1) {
          const cl = merge(r), syn = +ls.get(SKEY) || 0, at = this.d.at || 0; // 雲端有這台沒看過的進度才處理；這台也有沒上傳的進度就合併
          if (cl.at > syn && cl.at !== at) { put(this.d, at === syn ? cl : join(cl, this.d)); ls.set(KEY, JSON.stringify(this.d)); this.onCloud?.(); }
        }
        if (v.run && !this.runTouched) { const lr = this.getRun(), cr = parse(v.run); if (cr && (cr.at || 0) > (lr?.at || 0) && !this.runTouched) { ls.set(RKEY, v.run); this.onCloud?.(); } }
      }
      this.doc = doc; this.set('cloud'); this.dirty = true; this.push();
    } catch (e) { console.warn('cloud save', e?.code || e); this.doc = null; this.set('local'); }
  },
  set(s) { this.status = s; this.onStatus?.(s); },
  async push() { if (!this.doc || this.busy) return; this.busy = true; clearTimeout(this.tm); this.tm = setTimeout(async () => { this.dirty = false; const at = this.d.at; try { await this.doc.set({ json: JSON.stringify(this.d), run: ls.get(RKEY) || '', at: Date.now() }); ls.set(SKEY, at); this.set('cloud'); } catch (e) { console.warn('cloud push', e?.code || e); this.set('local'); } this.busy = false; if (this.dirty) this.push(); }, 1200); },
  // 中途存檔
  putRun(r, cloud) { if (!r) return; this.runTouched = true; r.at = Date.now(); ls.set(RKEY, JSON.stringify(r)); if (cloud) this.push(); }, getRun() { const r = parse(ls.get(RKEY)); return r && r.v === 1 && r.weapons?.length ? r : null; }, clearRun() { this.runTouched = true; ls.del(RKEY); },
  // 存檔碼
  export() { const j = JSON.stringify(this.d), b = btoa(unescape(encodeURIComponent(j))); return 'OBORO1.' + sum(b) + '.' + b; },
  import(t) { const m = /^OBORO1\.([a-z0-9]+)\.([A-Za-z0-9+/=]+)$/.exec(String(t).replace(/\s/g, '')); if (!m || sum(m[2]) !== m[1]) return false; let o; try { o = JSON.parse(decodeURIComponent(escape(atob(m[2])))); } catch { return false; } if (!o || o.v !== 1) return false; put(this.d, merge(o)); this.write(); return true; },
  reset() { put(this.d, { ...blank(), opt: this.d.opt }); this.clearRun(); this.write(); },
};
