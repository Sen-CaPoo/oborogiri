// 成長與目標的資料：神諭、神器、神威共鳴、鍛刀、角色覺醒、出陣御守、御印、今宵異變
import { HEROES, WEAPONS, BLESS, blessCost, STAGE_DATA, DEPTH, ORDER, STAGE_NAME } from './data.js';

// ───── 神諭：每場隨機三選一，效果只在當場有效 ─────
export const ORACLE = {
  burst: { n: '爆魂', g: '爆', el: 'fire', d: '祓除妖怪時 25% 機率引爆，傷及周圍' },
  thunder: { n: '雷足', g: '雷', el: 'bolt', d: '閃避結束時，八道落雷轟擊四周' },
  chain: { n: '連鎖', g: '鎖', el: 'bolt', d: '會心時電光再跳向附近 4 隻妖怪' },
  leech: { n: '血契', g: '血', el: 'blood', d: '每祓除 15 隻，回復 3% 生命' },
  echo: { n: '殘響', g: '響', el: 'moon', d: '武器發動時 30% 機率立刻再發動一次' },
  tide: { n: '引潮', g: '潮', el: 'water', d: '每 10 秒吸來全場魂玉，經驗 +15%' },
  gold: { n: '點金', g: '金', el: 'holy', d: '銅錢掉落 ×3' },
  shatter: { n: '碎冰', g: '氷', el: 'ice', d: '攻擊 8% 機率凍結；凍結的妖怪倒下時碎裂傷及周圍' },
  giant: { n: '巨神', g: '巨', el: 'holy', d: '攻擊範圍 +35%，傷害 +10%' },
  haste: { n: '神速', g: '速', el: 'wind', d: '武器冷卻 −22%' },
  judge: { n: '天罰', g: '罰', el: 'holy', d: '每 5 秒降下光柱，擊中生命最高的 6 隻妖怪' },
  swallow: { n: '飛燕', g: '燕', el: 'wind', d: '閃避可連用 +1 次，冷卻 −35%' },
  brink: { n: '背水', g: '背', el: 'blood', d: '生命越低傷害越高，最多 +100%' },
  swarm: { n: '分靈', g: '分', el: 'petal', d: '所有武器數量 +1' },
  eye: { n: '心眼', g: '眼', el: 'moon', d: '會心率 +15%，會心傷害 +60%' },
  ward: { n: '金剛', g: '剛', el: 'ice', d: '每 9 秒生成護罩，抵銷一次傷害並震開妖怪' },
  feast: { n: '餓鬼道', g: '狂', el: 'fire', d: '狂瀾累積 +40%，持續 +4 秒' },
  might: { n: '神威', g: '威', el: 'fire', d: '奧義充能 +50%，施放後 6 秒傷害 ×1.6' },
  star: { n: '隕火', g: '隕', el: 'fire', d: '每 3 秒一顆隕火砸向妖怪最密的地方' },
  shade: { n: '影武者', g: '影', el: 'shadow', d: '影子跟在身旁，每 0.7 秒揮出一記大斬擊' },
};
export const OID = Object.keys(ORACLE);

// ───── 神器：每次「首次通過某關某難度」換得一件，永久擁有，出陣前裝備 ─────
export const RELIC = {
  kusanagi: { n: '草薙劍', g: '劍', el: 'holy', d: '起始武器開局就是 Lv 6', u: '起始武器開局就是 Lv 8' },
  yata: { n: '八咫鏡', g: '鏡', el: 'moon', d: '30% 機率完全彈開傷害，並震退周圍', u: '彈開機率 45%' },
  magatama: { n: '八尺瓊勾玉', g: '玉', el: 'wind', d: '開局立刻獲得一次神諭', u: '開局獲得兩次神諭' },
  tamate: { n: '龍宮玉匣', g: '匣', el: 'water', d: '稀世寶珠第 2 分鐘就現世，祝福延長為 90 秒', u: '寶珠第 1 分鐘現世，祝福延長為 120 秒' },
  kozuchi: { n: '打出小槌', g: '槌', el: 'holy', d: '銅錢 +60%；本場每拿到 400 銅錢，傷害 +5%', u: '銅錢 +100%；每 250 銅錢傷害 +5%，上限 +150%' },
  hagoromo: { n: '天之羽衣', g: '羽', el: 'petal', d: '閃避可連用 +1 次，移動 +10%', u: '可多連用 2 次，移動 +15%' },
  onimen: { n: '般若鬼面', g: '鬼', el: 'blood', d: '狂瀾累積 +60%', u: '狂瀾累積 +100%，持續 +3 秒' },
  gourd: { n: '酒吞葫蘆', g: '酒', el: 'fire', d: '傷害 +35%，受到的傷害 +20%', u: '傷害 +60%，受到的傷害 +20%' },
  foxfire: { n: '九尾狐火', g: '狐', el: 'ice', d: '每 1.6 秒放出三枚追蹤狐火', u: '狐火增為五枚' },
  drum: { n: '雷神太鼓', g: '鼓', el: 'bolt', d: '每 6 秒擂響太鼓，落雷轟擊 10 隻妖怪', u: '每 4 秒擂響，落雷轟擊 16 隻' },
  fan: { n: '風神團扇', g: '風', el: 'wind', d: '閃避時捲起貫穿全場的風刃', u: '風刃增為五道，威力 +50%' },
  hairpin: { n: '雪女之簪', g: '雪', el: 'ice', d: '攻擊 6% 機率凍結；對凍結的妖怪傷害 +50%', u: '凍結機率 10%；對凍結的妖怪傷害 +100%' },
  phoenix: { n: '鳳凰尾羽', g: '鳳', el: 'fire', d: '每場滿血復活一次，復活後立刻進入狂瀾', u: '每場可復活兩次' },
  sake: { n: '神酒', g: '醸', el: 'petal', d: '最大生命 +35%，每秒回復 +1.5', u: '最大生命 +60%，每秒回復 +3' },
  scale: { n: '龍鱗', g: '鱗', el: 'water', d: '每次受到的傷害 −4，免疫減速', u: '每次受到的傷害 −7，免疫減速' },
  sight: { n: '千里眼', g: '眼', el: 'moon', d: '升級與神諭都多一個選項', u: '升級與神諭都多兩個選項' },
  omikuji: { n: '大吉籤', g: '吉', el: 'blood', d: '吉與大吉卡出現機率 ×2', u: '吉與大吉卡出現機率 ×3' },
  sundial: { n: '日晷', g: '日', el: 'holy', d: '武器冷卻 −15%', u: '武器冷卻 −22%' },
  tsukuyomi: { n: '月讀之瞳', g: '瞳', el: 'moon', d: '會心率 +12%，會心傷害 +50%', u: '會心率 +20%，會心傷害 +80%' },
  gogyo: { n: '五行御守', g: '五', el: 'wind', d: '可攜帶的武器 +1（最多 7 把）', u: '可攜帶的武器 +1，傷害 +15%' },
  kagutsuchi: { n: '迦具土之焰', g: '焰', el: 'fire', d: '奧義傷害 +80%，開局奧義全滿', u: '奧義傷害 +150%，充能 +30%' },
  knot: { n: '結緣繩', g: '結', el: 'petal', d: '一組共鳴只需其中一把覺醒，施放間隔減半', u: '只需一把覺醒，間隔減半，威力 +60%' },
  crown: { n: '百鬼之冠', g: '冠', el: 'shadow', d: '強敵出現次數 ×2，寶匣也跟著變多', u: '強敵出現次數 ×3' },
  shard: { n: '碎月之片', g: '月', el: 'moon', d: '武器滿級就能覺醒，不需要對應秘寶', u: '滿級就能覺醒，每把覺醒武器讓全體傷害 +5%' },
};
export const RID = Object.keys(RELIC);
export const UP_COST = 4000; // 神器開光：效果升為 u

// ───── 神器合技：同時裝備指定的神器就會發動；全部開光後升為「極」（x） ─────
export const COMBO = {
  fujin: { n: '風神雷神', r: ['fan', 'drum'], el: 'bolt', d: '太鼓環身擂響，兩道雷暴龍捲橫掃戰場', x: '龍捲增為四道，落雷更密' },
  soryu: { n: '蒼龍昇天', r: ['tamate', 'scale'], el: 'water', d: '蒼龍盤旋護身再衝上天，擊退四周並回復 6% 生命', x: '雙龍齊出，回復 10% 生命' },
  nichi: { n: '日月蝕刻', r: ['sundial', 'tsukuyomi'], el: 'moon', d: '每 13 秒停住時間 2 秒，期間攻擊必定會心', x: '時間停止 3.2 秒' },
  phoenix: { n: '不死火鳥', r: ['phoenix', 'kagutsuchi'], el: 'fire', d: '火鳥貫穿戰場，沿途留下火海', x: '兩隻火鳥交錯飛過' },
  shuten: { n: '神鬼共飲', r: ['gourd', 'sake'], el: 'petal', d: '生命高於七成時傷害 +30%；定時噴出酒焰並回復 5% 生命', x: '傷害加成升為 +50%，酒焰噴兩圈' },
  kio: { n: '鬼王號令', r: ['onimen', 'crown'], el: 'blood', d: '鬼王之手砸向妖怪最密的地方，狂瀾中頻率 ×3', x: '一次砸下兩掌' },
  fuku: { n: '七福招財', r: ['kozuchi', 'omikuji'], el: 'holy', d: '金幣從天而降，持有的銅錢越多威力越高', x: '金幣雨加倍，並多掉銅錢' },
  kyojin: { n: '千眼鏡陣', r: ['sight', 'yata'], el: 'holy', d: '四面神鏡列陣，光束在妖怪之間折射', x: '六面神鏡，折射次數加倍' },
  gogyo: { n: '五行輪轉', r: ['gogyo', 'knot'], el: 'wind', d: '火、水、雷、冰、風依序爆發，輪轉不息', x: '每次同時發動兩種屬性' },
  zan: { n: '斬月一閃', r: ['kusanagi', 'shard'], el: 'moon', d: '每 4.5 秒一刀，斬開整個畫面', x: '追加一刀，交叉成十字' },
  kitsune: { n: '狐火靈環', r: ['foxfire', 'magatama'], el: 'ice', d: '九枚狐火環繞護身，碰到的妖怪都會燃燒', x: '內外兩圈共十八枚' },
  setsuka: { n: '雪花亂舞', r: ['hairpin', 'hagoromo'], el: 'ice', d: '閃避時綻開雪花，凍結周圍；沒閃避時每 6 秒自動綻放', x: '範圍 +40%，冰晶二次爆裂' },
  sanshu: { n: '天孫降臨', r: ['kusanagi', 'yata', 'magatama'], el: 'holy', d: '三種神器齊聚。巨劍從天而降，淨化全場彈幕，並獲得 3 秒無敵', x: '威力 +60%，回復 25% 生命' },
  setsu: { n: '雪月花', r: ['hairpin', 'tsukuyomi', 'hagoromo'], el: 'petal', d: '雪凍結全場、月斬開黑夜、花送走一切，三連擊', x: '月之斬擊加倍' },
  hyakki: { n: '百鬼夜行', r: ['onimen', 'crown', 'foxfire'], el: 'shadow', d: '率領幽冥妖怪列隊橫越戰場，所過之處片甲不留', x: '隊伍加長一倍' },
  takara: { n: '寶船入港', r: ['kozuchi', 'omikuji', 'tamate'], el: 'holy', d: '寶船駛過戰場輾壓妖怪，沿途撒下銅錢與補給', x: '必定掉落寶匣' },
  amate: { n: '天照再臨', r: ['phoenix', 'kagutsuchi', 'sundial'], el: 'fire', d: '太陽升起 5 秒，日芒橫掃四方，武器冷卻減半', x: '持續 7 秒，日芒加倍' },
  oeyama: { n: '大江山鬼宴', r: ['gourd', 'onimen', 'drum'], el: 'blood', d: '八記重鼓，每一擊都震開更大的一圈，最後以鬼掌收尾', x: '每記重鼓都凍結妖怪一瞬' },
};
export const CID = Object.keys(COMBO);
export const combosOf = eq => CID.filter(k => COMBO[k].r.every(r => eq.includes(r)));                 // 目前裝備湊成的合技
export const comboMax = (d, k) => COMBO[k].r.every(r => d.up?.[r]);                                     // 是否為「極」
export const combosNear = (d, eq) => CID.filter(k => COMBO[k].r.every(r => d.rel?.[r]) && COMBO[k].r.filter(r => !eq.includes(r)).length === 1); // 只差一件

// ───── 神威共鳴：兩把武器都覺醒後自動發動的合技 ─────
export const RESO = {
  guren: { n: '紅蓮煉獄', a: 'hien', b: 'goka', el: 'fire', d: '火柱一圈圈向外炸開' },
  zero: { n: '永凍零界', a: 'hyoso', b: 'suiryu', el: 'ice', d: '凍結全場，冰晶叢破土而出' },
  chidori: { n: '千鳥雷遁', a: 'raitei', b: 'kunai', el: 'bolt', d: '一道雷光連續貫穿 24 隻妖怪' },
  yaoyorozu: { n: '八百萬神降', a: 'ofuda', b: 'kekkai', el: 'holy', d: '十二道光柱降臨，並回復生命' },
  gekka: { n: '月下劍舞', a: 'gojin', b: 'tsukiwa', el: 'moon', d: '十二道月光斬擊席捲四周' },
  tensho: { n: '天照櫻嵐', a: 'sakura', b: 'amaya', el: 'petal', d: '六道旋轉光矢橫掃戰場' },
};
export const resoOf = id => { for (const k in RESO) if (RESO[k].a === id || RESO[k].b === id) return [k, RESO[k].a === id ? RESO[k].b : RESO[k].a]; return null; };

// ───── 鍛刀：對單一武器的永久強化 ─────
export const FORGE = [{ n: '初鍛', c: 300, d: '傷害 +20%' }, { n: '百鍊', c: 800, d: '冷卻 −12%，範圍 +12%' }, { n: '名刀', c: 1800, d: '取得時直接 Lv 4，傷害再 +20%' }];

// ───── 祓刃師覺醒 ─────
export const MAST = [
  { n: '壹', c: 400, d: () => '傷害 +8%，最大生命 +10%' },
  { n: '貳', c: 900, d: h => ({ akane: '傷害 +12%', soma: '護甲 +2，持續 +10%', shion: '冷卻 −8%，移動 +6%', hakua: '經驗 +15%，運氣 +20%', oboro: '會心 +10%，會心傷害 +30%', shigure: '範圍 +12%，每秒回復 +1.2' })[h] },
  { n: '參', c: 1800, d: h => `「${WEAPONS[HEROES[h].weapon].name}」開局 Lv 4` },
  { n: '肆', c: 3200, d: () => '奧義傷害 +50%，充能 +25%' },
  { n: '真', c: 5200, d: h => `真名解放：開局就持有覺醒的「${WEAPONS[HEROES[h].weapon].evo.name}」` },
];

// ───── 出陣御守：單場消耗品 ─────
export const PREP = {
  lv: { n: '開竅符', c: 200, g: '竅', el: 'ice', d: '開局連升 4 級' }, ora: { n: '神諭籤', c: 300, g: '諭', el: 'holy', d: '開局獲得一次神諭' }, orb: { n: '寶珠香', c: 250, g: '香', el: 'petal', d: '稀世寶珠第 2 分鐘現世' },
  fever: { n: '狂宴酒', c: 250, g: '宴', el: 'fire', d: '狂瀾累積 +50%' }, gold: { n: '招福貓', c: 300, g: '福', el: 'holy', d: '本場銅錢 ×1.6' }, life: { n: '還魂符', c: 450, g: '魂', el: 'wind', d: '復活次數 +1' },
};

// ───── 御印：每關三枚，任何難度通關時達成即可 ─────
const M = { K: n => ({ t: `祓除 ${n.toLocaleString()} 隻`, f: G => G.kills >= n, v: G => [G.kills, n] }), C: n => ({ t: `最高連斬 ${n.toLocaleString()}`, f: G => G.bestCombo >= n, v: G => [G.bestCombo, n] }), U: n => ({ t: `施放奧義 ${n} 次`, f: G => G.ults >= n, v: G => [G.ults, n] }), F: n => ({ t: `進入狂瀾 ${n} 次`, f: G => G.fvN >= n, v: G => [G.fvN, n] }), T: n => ({ t: `承受傷害低於 ${n}`, f: G => G.taken < n, v: G => [Math.round(G.taken), n] }), E: n => ({ t: `覺醒 ${n} 把武器`, f: G => G.weapons.filter(w => w.evo).length >= n, v: G => [G.weapons.filter(w => w.evo).length, n] }), R: n => ({ t: `觸發 ${n} 種神威共鳴`, f: G => G.resN >= n, v: G => [G.resN, n] }), B: n => ({ t: `${n} 秒內擊敗最後的頭目`, f: G => G.lastBoss <= n, v: G => [Math.round(G.lastBoss), n] }), O: n => ({ t: `開啟 ${n} 顆寶珠`, f: G => G.orbN >= n, v: G => [G.orbN, n] }), S: n => ({ t: `奉納賽錢箱 ${n} 次`, f: G => G.offer >= n, v: G => [G.offer, n] }), D: n => ({ t: `在「${DEPTH[n].n}」以上通關`, f: G => G.depth >= n, v: G => [G.depth, n] }) };
export const SEAL = { 0: [M.K(8000), M.F(12), M.T(300)], 3: [M.S(4), M.E(4), M.B(30)], 1: [M.U(8), M.K(11000), M.D(1)], 4: [M.O(2), M.F(18), M.T(300)], 5: [M.E(5), M.C(4000), M.B(30)], 2: [M.R(2), M.K(16000), M.D(2)] };
export const SLOT_AT = [0, 0, 4, 10, 18]; // 第 n 格裝備欄需要的御印數
export const sealCount = d => Object.values(d.seal || {}).reduce((a, m) => a + ((m & 1) + (m >> 1 & 1) + (m >> 2 & 1)), 0);
export const YOMI_AT = [2, 5]; // 通過幾個關卡的黃泉難度，再多開一格
export const yomiN = d => ORDER.filter(i => (d.depthClear[i] ?? -1) >= 4).length;
export const slots = d => SLOT_AT.filter(n => sealCount(d) >= n).length + YOMI_AT.filter(n => yomiN(d) >= n).length;
// 推薦配裝：窮舉目前格數能放下的組合，收集合技總分接近最高的各種搭法；回傳 [合技清單鍵, 神器陣列]，每種搭法一套
export function bestSets(d) {
  const O = RID.filter(k => d.rel[k]), n = Math.min(slots(d), O.length), at = Object.fromEntries(O.map((k, i) => [k, i])), C = CID.filter(k => COMBO[k].r.every(r => r in at)).map(k => [COMBO[k].r.reduce((a, r) => a | 1 << at[r], 0), COMBO[k].r.length > 2 ? 2.6 : 1.3]), M = new Map(); let top = 0;
  const go = (i, m, c) => { if (c === n) { let s = 0, q = 0; for (let k = 0; k < C.length; k++) if ((m & C[k][0]) === C[k][0]) { s += C[k][1]; q |= 1 << k; } if (!s || s < top - 1.5) return; if (s > top) top = s; const o = M.get(q); if (!o) M.set(q, [s, m, 1]); else if (Math.random() * ++o[2] < 1) o[1] = m; return; } for (let k = i; k <= O.length - (n - c); k++) go(k + 1, m | 1 << k, c + 1); }; go(0, 0, 0);
  return [...M.values()].filter(q => q[0] >= top - 1.5).map(q => O.filter((_, i) => q[1] >> i & 1));
}

// ───── 進度計算 ─────
export const clears = d => STAGE_DATA.reduce((a, _, i) => a + (d.depthClear[i] ?? -1) + 1, 0);           // 已通過的「關卡×難度」數
export const relicPend = d => Math.max(0, Math.min(RID.length, clears(d)) - Object.keys(d.rel || {}).length); // 還沒領的神器
export const stageOpen = (d, i) => { const k = ORDER.indexOf(i); return k === 0 || ORDER.slice(k - 1).some(j => d.clear[j] > 0); };
export const firstGold = (i, dp) => Math.round(1000 * (1 + ORDER.indexOf(i) * .25) * (1 + dp * .4) / 50) * 50;
export function nextGoal(d) {
  const p = relicPend(d); if (p) return { t: `有 ${p} 件神器可以領取`, go: 'relic' };
  for (const i of ORDER) if ((d.depthClear[i] ?? -1) < 0 && stageOpen(d, i)) return { t: `通過「${STAGE_NAME[i]}」`, r: '神器 ×1', go: 'map', s: i, dp: 0 };
  let b = null; for (const i of ORDER) { const m = (d.depthClear[i] ?? -1) + 1; if (m < 4 && (!b || m < b.dp)) b = { s: i, dp: m }; } if (b) return { t: `在「${DEPTH[b.dp].n}」通過「${STAGE_NAME[b.s]}」`, r: '神器 ×1', go: 'map', ...b };
  const n = sealCount(d); if (n < 18) { const i = ORDER.find(i => (d.seal?.[i] || 0) !== 7), q = SEAL[i].findIndex((_, k) => !((d.seal?.[i] || 0) >> k & 1)); return { t: `${STAGE_NAME[i]}的御印：${SEAL[i][q].t}`, r: `御印 ${n}／18`, go: 'map', s: i, dp: Math.max(0, ...[1, 2, 3].filter(x => SEAL[i][q].t.includes(DEPTH[x].n))) }; }
  for (const i of ORDER) if ((d.depthClear[i] ?? -1) === 3) return { t: `在「黃泉」通過「${STAGE_NAME[i]}」`, r: '專屬衣裝', go: 'map', s: i, dp: 4 };
  { const n = Object.keys(d.comboSeen || {}).length; if (n < CID.length && Object.keys(d.rel).length > 5 && n < 6) return { t: `發動 6 種神器合技（目前 ${n} 種）`, r: '試試不同配裝', go: 'relic' }; }
  if (d.day !== dayKey()) return { t: '完成今晚的今宵異變', r: '＋1,500 銅錢', go: 'map', kind: 'daily' }; return { t: d.rush ? '刷新逢魔試煉的最快紀錄' : '七位頭目連戰：逢魔試煉', r: d.rush ? '' : '＋4,000 銅錢', go: 'map', kind: 'rush' };
}

// ───── 今宵異變：每天一場，依日期決定關卡、角色與兩條異變 ─────
export const MUT = {
  mania: { n: '狂宴之夜', d: '狂瀾永不停歇，妖怪速度 +25%' }, rain: { n: '神諭如雨', d: '每 25 秒一次神諭' }, swarm: { n: '小鬼大軍', d: '妖怪數量 +60%，生命 −45%' }, giants: { n: '巨妖之夜', d: '妖怪巨大化，生命 ×2，經驗 ×2.5' },
  storm: { n: '雷暴', d: '落雷不分敵我持續轟擊' }, golden: { n: '黃金夜', d: '銅錢 ×3，招福鬼頻繁出沒' }, armory: { n: '百刃', d: '開局就帶著四把隨機武器' }, frail: { n: '一刀兩斷', d: '傷害 ×2.5，受到的傷害 ×2' },
};
export const dayKey = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
export function daily(key = dayKey()) {
  let s = Math.imul(key, 2654435761) >>> 0; const r = n => { s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 >>> 0; s = Math.imul(s ^ s >>> 13, 3266489917) >>> 0; return ((s ^ s >>> 16) >>> 0) % n; };
  const H = Object.keys(HEROES), K = Object.keys(MUT), a = r(K.length); let b = r(K.length - 1); if (b >= a) b++; return { key, stage: ORDER[r(ORDER.length)], hero: H[r(H.length)], mut: [K[a], K[b]], gold: 1500 };
}

// ───── 大願：銅錢的長期去處，每一級永久提升傷害與生命 ─────
export const VOW_MAX = 50, vowCost = n => 4000 + n * 1000, vowPow = n => n * .02;
export const refundBless = d => { let s = 0; for (const k in d.bless) if (BLESS[k]) for (let i = 0; i < d.bless[k]; i++) s += blessCost(k, i); return s; };
