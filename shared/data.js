// ゲームの中身(名前・値段・効果)。数値の理由は DESIGN.md を参照
export const RES = ['ore', 'parts', 'know'];
export const RES_INFO = {
  ore: { name: '鉱石', role: '採掘', roleLong: '採掘係', verb: '掘る', skill: '大発破', skillDesc: '鉱石を一気に得る。15秒間、全員のタップ×2' },
  parts: { name: '部品', role: '生産', roleLong: '生産係', verb: '組む', skill: '突貫工事', skillDesc: '部品を一気に得る。15秒間、設備の値段15%引き' },
  know: { name: '知識', role: '研究', roleLong: '研究係', verb: '調べる', skill: 'ひらめき', skillDesc: '知識を一気に得る。15秒間、全生産+30%' },
};
export const MAX_PLAYERS = 9;

const eq = (id, line, tier, name, cost, res, prod, growth, desc) => ({ id, line, tier, name, cost, res, prod, growth, desc });
export const EQUIP = [
  eq('o1', 'ore', 1, 'つるはし台', 10, 'ore', 0.5, 1.15, '台が勝手に掘ってくれる'),
  eq('o2', 'ore', 2, '掘削ドリル', 200, 'parts', 4, 1.16, 'うるさいが頼もしい'),
  eq('o3', 'ore', 3, '坑道列車', 60000, 'parts', 100, 1.16, '夜どおし走る貨車'),
  eq('o4', 'ore', 4, '大穴採掘機', 1e7, 'parts', 2000, 1.16, '底が見えない'),
  eq('o5', 'ore', 5, '地脈ポンプ', 3e9, 'parts', 50000, 1.16, '地下の熱ごと吸い上げる'),
  eq('o6', 'ore', 6, '月の錨', 1.5e12, 'parts', 1.5e6, 1.16, '月を引き寄せて削る'),
  eq('p1', 'parts', 1, '作業台', 60, 'ore', 0.4, 1.15, 'ねじ1本から始めよう'),
  eq('p2', 'parts', 2, '組立アーム', 3000, 'ore', 3.5, 1.16, '右手だけで働く'),
  eq('p3', 'parts', 3, '鋳造炉', 600000, 'ore', 85, 1.16, 'あたたかいので猫が来る'),
  eq('p4', 'parts', 4, '歯車工場', 1e8, 'ore', 1700, 1.16, '歯車が歯車を作る'),
  eq('p5', 'parts', 5, '自律工廠', 3e10, 'ore', 40000, 1.16, '誰も設計図を見たことがない'),
  eq('p6', 'parts', 6, '夜光造船所', 1.5e13, 'ore', 1.2e6, 1.16, '空を渡る船の部品まで作る'),
  eq('k1', 'know', 1, '観察ノート', 40, 'parts', 0.3, 1.15, '気づいたことを書く'),
  eq('k2', 'know', 2, '星見の鏡', 1500, 'parts', 2.5, 1.16, '遠い光を集める'),
  eq('k3', 'know', 3, '灯火書庫', 300000, 'parts', 60, 1.16, '本が勝手に開く'),
  eq('k4', 'know', 4, '計算機関', 5e7, 'parts', 1200, 1.16, '蒸気で考える'),
  eq('k5', 'know', 5, '夢見る計器', 1.5e10, 'parts', 30000, 1.16, '明日の値を指す'),
  eq('k6', 'know', 6, '暦の塔', 8e12, 'parts', 900000, 1.16, '朝の来る日を知っている'),
];
export const EQ = Object.fromEntries(EQUIP.map((e) => [e.id, e]));
export const TIER_SEC = [0, 0, 0, 1, 2, 4, 6]; // 設備の段ごとに、必要な修復済み区画の数
export const NEXT_TIER_NEED = 5; // 次の設備が開くのに必要な、1つ前の設備の数
export const MILESTONES = [10, 25, 50, 75, 100]; // この数に届くたび生産×2。以後は50個ごと

// 強化。設備の改良(8段階×18)+タップ+全体
export const UPGRADES = [];
const up = (o) => UPGRADES.push(o);
const T1BASE = { o1: 60, p1: 80, k1: 60 };
const KBASE = { 2: 200, 3: 4e4, 4: 6e6, 5: 1.5e9, 6: 6e11 };
for (const e of EQUIP) {
  [5, 20, 40, 70, 110, 160, 220, 300].forEach((need, j) => up({
    id: `${e.id}u${j + 1}`, kind: 'eq', eq: e.id, need, name: `${e.name}の改良${'ⅠⅡⅢⅣⅤⅥⅦⅧ'[j]}`, desc: `${e.name}の生産×2`,
    res: e.tier === 1 ? e.line : 'know', cost: (e.tier === 1 ? T1BASE[e.id] : KBASE[e.tier]) * Math.pow(20, j), mult: 2,
  }));
}
[['丈夫な手袋', 15, 'ore'], ['ふたり用の柄', 120, 'ore'], ['油をさす', 60, 'parts'], ['拍子をとる', 400, 'parts'], ['手順書', 150, 'know'], ['灯りつきの手袋', 2e3, 'know'],
  ['増幅ばね', 4e4, 'know'], ['共鳴ハンマー', 1.5e6, 'know'], ['重力の手', 9e7, 'know'], ['夜を割る手', 8e9, 'know'], ['流星のこぶし', 1.2e12, 'know'], ['巨人の拍手', 2e14, 'know'], ['太陽をなでる手', 5e16, 'know'], ['朝をつかむ手', 2e19, 'know']]
  .forEach(([name, cost, res], i) => up({ id: `t${i + 1}`, kind: 'tap', name, cost, res, seq: i, mult: 2, pct: i >= 2 ? 0.01 : 0,
    desc: i >= 2 ? 'タップ×2。さらに毎秒生産の1%を上乗せ' : 'タップで得る量×2' }));
[['夜勤表', 500], ['連絡管', 2e4], ['共同炊事場', 8e5], ['歯車言語', 4e7], ['灯りの網', 2e9], ['月時計', 1e11], ['夜のしくみ', 6e12], ['朝の設計図', 4e14], ['星の配線', 4e16], ['大きな約束', 5e18], ['夜空の歯車', 7e20], ['さいごの灯り', 1e23]]
  .forEach(([name, cost], i) => up({ id: `g${i + 1}`, kind: 'all', name, cost, res: 'know', seq: i, mult: 1.5, desc: '全生産×1.5' }));
[['助手の油', 500, '助手ロボのタップ×3'], ['助手の歌', 6e4, '助手ロボのタップ×3'], ['助手の夢', 2e7, '助手ロボのタップ×3']]
  .forEach(([name, cost, desc], i) => up({ id: `r${i + 1}`, kind: 'robot', name, cost, res: 'know', seq: i, mult: 3, desc }));
[['合図の笛', 900, '特技の待ち時間−8秒'], ['号令の鐘', 3e6, '特技の待ち時間−8秒']]
  .forEach(([name, cost, desc], i) => up({ id: `s${i + 1}`, kind: 'skill', name, cost, res: 'know', seq: i, desc }));
export const UP = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

// 装置の8区画
export const SECTIONS = [
  { name: '炉心', unlock: 'exp', unlockName: '遠征', unlockDesc: '探検隊を送り出せる。早く帰る旅か、大物をねらう旅か' },
  { name: '導管', unlock: 'power', unlockName: '配電盤', unlockDesc: '電力を4か所に振り分ける。いつでも変えられる' },
  { name: '見張り塔', unlock: 'beast', unlockName: '夜の獣', unlockDesc: '全員で挑む戦い。弱点の役割で攻めよう' },
  { name: '歯車室', unlock: 'gears', unlockName: '歯車盤', unlockDesc: '歯車を並べて合体させる。となりに置く物が大事' },
  { name: '格納庫', unlock: 'drones', unlockName: 'ドローン', unlockDesc: '3機に仕事を任せられる。何を自動にする?' },
  { name: '圧力室', unlock: 'heat', unlockName: '臨界運転', unlockDesc: '出力を上げるほど熱くなる。みんなで冷やそう' },
  { name: '鋳造室', unlock: 'recast', unlockName: '鋳直し', unlockDesc: '設備をすべて溶かし、大きな倍率に変える' },
  { name: '天窓', unlock: 'dawn', unlockName: '夜明け', unlockDesc: '朝が来る' },
];
export const STEPS = 5;
// 炉心の5段階だけは、遊びの基本を1つずつ開く
export const FIRST_STEPS = [
  { unlock: 'parts', name: '工房', desc: '「生産」の役割と設備が開いた' },
  { unlock: 'skill', name: '特技と助手', desc: '特技が使える。違う役割で続けると連携になる' },
  { unlock: 'know', name: '研究室', desc: '「研究」の役割と設備が開いた。強化の多くは知識で買う' },
  { unlock: 'event', name: '夜の空', desc: 'ときどき全員イベントが起きる' },
  { unlock: 'exp', name: '遠征', desc: '探検隊を送り出せる' },
];
export const STEP_BONUS = 1.1;
// 人数で必要量を変える(4人=1倍)。人が増えると生産も増えるため。多いほど得なのは変わらない
export const crewCost = (n) => Math.pow(Math.max(1, n), CREW_POW) / Math.pow(4, CREW_POW);
export const CREW_POW = 1.5;
// 各段階の目安の長さ(秒)。目安の1.2倍を過ぎると「追い風」が吹き、必要量が1分ごとに減っていく
// 部屋の長さ。len=1周の時間の倍率、gap=イベントなどの間隔、star=曙光の倍率
export const LENGTHS = { short: { name: 'さくっと', desc: '1周 約1時間', len: 0.5, gap: 0.65, star: 1 }, long: { name: 'じっくり', desc: '1周 約2時間・曙光×1.5', len: 1, gap: 1, star: 1.5 } };
export const lenOf = (s) => LENGTHS[s.len] || LENGTHS.long;
export const stepTarget = (sec, step, len = 1) => (sec === 0 ? [75, 100, 130, 150, 200][step] : 187) * len;
// 予定(1周120分)より早く進んでいる部屋は「夜が深まり」必要量が増え、遅い部屋は減る。1分の差ごとに10の PACE 乗
export const PACE = 0.09, PACE_MIN = -4, PACE_MAX = 5;
export const schedule = (sec, step, len = 1) => { let t = 0; for (let i = 0; i < sec * 5 + step; i++) t += stepTarget(Math.floor(i / 5), i % 5, len); return t; }; // その段階が始まる予定の秒
export const TAIL_HALF = 45;

// 導きカード(区画の3段階目と5段階目で、3枚から1枚を投票で選ぶ)
export const CARDS = [
  { id: 'deepvein', name: '深い鉱脈', desc: '鉱石×1.9' },
  { id: 'assembly', name: '流れ作業', desc: '部品×1.9' },
  { id: 'library', name: '夜ふかしの書庫', desc: '知識×1.9' },
  { id: 'trinity', name: '三つ巴の誓い', desc: '全生産×1.35' },
  { id: 'gamble', name: '機械まかせ', desc: '全生産×1.7。ただしタップ×0.5' },
  { id: 'hand', name: '職人の手', desc: 'タップ×3' },
  { id: 'crowd', name: '円陣', desc: '動いている人1人につき全生産+12%(助手ロボも数える)' },
  { id: 'cheap', name: '値切り上手', desc: '設備の値段−25%' },
  { id: 'chain', name: '息ぴったり', desc: '連携の受付+5秒、特技で得る量×1.8' },
  { id: 'crit', name: '会心の予感', desc: '会心(タップ×8)の確率+7%' },
  { id: 'fest', name: 'お祭り好き', desc: 'イベントが1.4倍起きやすく、ごほうび×1.6' },
  { id: 'pour', name: '寄り道なし', desc: '修復に必要な量−18%' },
  { id: 'weak', name: '弱きを助ける', desc: 'いちばん生産の少ない資源×2.2(自動で切り替わる)' },
  { id: 'travel', name: '夜行列車', desc: '遠征にかかる時間−35%', need: 'exp' },
  { id: 'late', name: '大器晩成', desc: '選んでから1分ごとに全生産+4%(最大+120%)' },
  { id: 'early', name: '朝型宣言', desc: '今から8分間、全生産×3。その後は何もなし' },
  { id: 'oldpal', name: '古い仲間', desc: '1番目と2番目の設備の生産×6' },
  { id: 'newtech', name: '新型主義', desc: '持っている中で最上位の設備(各列)の生産×2.2' },
  { id: 'robots', name: '助手の気持ち', desc: '助手ロボのタップ×8' },
  { id: 'volt', name: '太い電線', desc: '配電盤の電力+3', need: 'power' },
  // ここから下は第2夜から出る
  { id: 'hunter', name: '狩人の誇り', desc: '追い払った獣1体につき全生産+12%', need: 'beast', night: 2 },
  { id: 'pilgrim', name: '旅人の日記', desc: '見つけた遺物1つにつき全生産+15%', need: 'exp', night: 2 },
  { id: 'gearheart', name: '歯車の心臓', desc: '歯車盤に置いた歯車1つにつき全生産+9%', need: 'gears', night: 2 },
  { id: 'fever', name: '月夜の連打', desc: '熱気が最大の人1人につき全生産+40%', night: 2 },
  { id: 'fan', name: '導きの束', desc: '持っている導き1枚につき全生産+8%', night: 2 },
];
export const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c]));

// 個人の腕前レベル。4レベルごとに1つ選ぶ(周回しても残る)
export const PERKS = [
  { id: 'quick', name: '早業', desc: '自分の特技の待ち時間−12%' },
  { id: 'crit', name: '急所の勘', desc: '自分の会心率+4%' },
  { id: 'arm', name: '剛腕', desc: '自分のタップ+35%' },
  { id: 'pour', name: '注ぎ手', desc: '自分が注ぐと8%おまけ' },
  { id: 'voice', name: 'かけ声', desc: '自分の特技で得る量+40%' },
  { id: 'deal', name: '交渉人', desc: '自分が買う設備は4%引き' },
  { id: 'party', name: 'お祭り人間', desc: 'イベントと獣への効き目+50%' },
];
export const PERK = Object.fromEntries(PERKS.map((c) => [c.id, c]));
export const perkMax = 4;
export const xpNeed = (lv) => Math.round(80 + 25 * Math.pow(lv, 1.6));

// 遠征
export const DESTS = ['廃坑の奥', '水没した書庫', '星見の丘', '歯車の墓場', '眠る駅', '灯台の跡', '凍った市場', '風の階段'];
export const EXP_KINDS = [
  { dur: 90, kind: 'haul', sec: 80, chance: 1 },
  { dur: 240, kind: 'haul', sec: 330, chance: 0.75 },
  { dur: 240, kind: 'relic', pow: 0.15, chance: 0.9 },
  { dur: 480, kind: 'relic', pow: 0.4, chance: 0.75 },
  { dur: 480, kind: 'haul', sec: 800, chance: 0.6 },
];
export const LETTERS = ['光る洞窟を見つけた。奥へ進む?', '道が二手に分かれている。遠い方へ行く?', '古い機関車が動きそうだ。乗ってみる?', '霧の向こうに灯りが見える。近づく?', '地図にない階段があった。下りてみる?'];
export const RELIC_NAMES = { ore: '黒曜の羅針盤', parts: '銀の設計図', know: '話すランプ', tap: '巨人の手袋', all: '朝のかけら' };

export const POWER_KEYS = ['ore', 'parts', 'know', 'tap'];
export const POWER_START = 6;
export const POWER_EACH = 0.25;

// 夜の獣。2体から挑む相手を選ぶ。all・tap は勝つたびに掛かる倍率
export const BEASTS = [
  { id: 'shade', name: '影の獣', desc: '弱点の役割ならダメージ3倍。弱点は9秒ごとに変わる', prize: '全生産×1.12、電力+1', all: 1.12, tap: 1, volt: 1, hp: 1 },
  { id: 'rock', name: '岩の獣', desc: 'タップは半分しか効かない。特技が5倍効く', prize: '全生産×1.25', all: 1.25, tap: 1, hp: 1.1 },
  { id: 'wind', name: '風の獣', desc: '体は小さいが、弱点が4秒ごとに変わる', prize: '全生産×1.08、タップ×1.5', all: 1.08, tap: 1.5, hp: 0.8 },
  { id: 'tri', name: '三つ首の獣', desc: '首ごとに効く役割が違う。3つとも落とそう', prize: '全生産×1.08、星のかけら+2', all: 1.08, tap: 1, shard: 2, hp: 1.15 },
];
// 天窓の最後に現れる、1周の締めの相手。残りの体力で戦い方が変わる。逃げられても朝は来る
export const LORD = { id: 'lord', name: '夜の主', desc: 'はじめは影、次は岩、最後は風。姿に合わせて攻めよう', prize: '曙光×1.3', hp: 1.6 };
export const LORD_SEC = 75;
export const beastForm = (f) => (f.id !== 'lord' ? f.id : f.hp > (f.max * 2) / 3 ? 'shade' : f.hp > f.max / 3 ? 'rock' : 'wind');
export const BEAST = Object.fromEntries([...BEASTS, LORD].map((b) => [b.id, b]));

export const GEAR_KINDS = { ore: '採掘歯車', parts: '生産歯車', know: '研究歯車', amp: '増幅歯車' };
export const gearValue = (l) => 0.2 * Math.pow(2.3, l - 1);
export const gearCostBase = 2e6;

export const DRONE_JOBS = [
  { id: 'ore', name: '採掘設備を買う' }, { id: 'parts', name: '生産設備を買う' }, { id: 'know', name: '研究設備を買う' },
  { id: 'upg', name: '強化を買う' }, { id: 'pour', name: '装置に注ぐ' }, { id: 'tap', name: '3種類をタップ' }, { id: 'cool', name: '炉を冷やす', need: 'heat' },
];
export const HEAT = [
  { name: '静か', mult: 1, heat: -5 }, { name: '通常', mult: 1.5, heat: 0.5 }, { name: '強', mult: 2.1, heat: 2 },
  { name: '全開', mult: 3, heat: 4.5 }, { name: '臨界', mult: 4.5, heat: 9 },
];
export const recastMult = (melted) => Math.pow(1 + melted / 260, 1.35);
export const RECAST_MIN = 100;

// 行商人の取引
export const TRADES = [
  { id: 'boost', name: '月の酒', desc: '持っている鉱石の半分と交換で、3分間 全生産×2' },
  { id: 'relic', name: '古い箱', desc: '持っている部品の半分と交換で、遺物(どれかの生産+20%)' },
  { id: 'gift', name: '試供品', desc: 'ただで、3種の資源を1分30秒ぶん' },
  { id: 'gamble', name: '伏せたカード', desc: 'ただで、半分の確率で5分ぶんの資源。外れると何もなし' },
  { id: 'shard', name: '星のかけら', desc: '持っている知識の半分と交換で、曙光のもと+2' },
];

// 流れ着いた箱: 買える物が35秒間1つもない時に届く
export const BOXES = [
  { id: 'res', name: '麻ぶくろ', desc: '3種の資源を40秒ぶん' },
  { id: 'sale', name: '割引の札', desc: '45秒間、設備の値段35%引き' },
  { id: 'tap', name: '熱い缶コーヒー', desc: '45秒間、タップ×3' },
];
export const DRY_SEC = 35;

// 周回: 次の夜の性質
export const NIGHTS = [
  { id: 'calm', name: '静かな夜', desc: 'いつもの夜', star: 1 },
  { id: 'fog', name: '霧の夜', desc: 'タップ×4、設備の生産×0.7', star: 1.1 },
  { id: 'star', name: '星降る夜', desc: 'イベントが2倍起きる。修復に必要な量+25%', star: 1.15 },
  { id: 'cold', name: '凍える夜', desc: '設備の値段+60%、特技で得る量×2.5', star: 1.2 },
  { id: 'twin', name: '双子の夜', desc: '導きカードの効果を2枚もらえる。修復に必要な量×3', star: 1.25 },
  { id: 'deep', name: '深い夜', desc: '修復に必要な量×5。腕に覚えのある人向け', star: 1.6 },
];
export const NIGHT = Object.fromEntries(NIGHTS.map((c) => [c.id, c]));

// 永続強化(曙光で買う)
export const STARS = [
  { id: 'mem', name: '朝の記憶', desc: '全生産×1.6', max: 999, cost: (l) => 2 + Math.floor(l / 2) },
  { id: 'hand', name: '手の記憶', desc: 'タップ×1.8', max: 999, cost: (l) => 1 + Math.floor(l / 2) },
  { id: 'box', name: '道具箱', desc: '1番目の設備を各10個持って始まる', max: 5, cost: (l) => 2 + 2 * l },
  { id: 'eye', name: '目利き', desc: '導きカードの選択肢+1', max: 2, cost: (l) => 4 + 4 * l },
  { id: 'volt', name: '予備電力', desc: '配電盤の電力+2', max: 4, cost: (l) => 3 + 2 * l },
  { id: 'breath', name: '深い息', desc: '特技の待ち時間−4秒', max: 3, cost: (l) => 3 + 3 * l },
  { id: 'path', name: '近道の地図', desc: '遠征にかかる時間−12%', max: 4, cost: (l) => 2 + 2 * l },
  { id: 'dream', name: '長い夢', desc: '留守の間の生産+10%', max: 5, cost: (l) => 1 + l },
  { id: 'start', name: '覚えている手順', desc: '最初から「工房」「特技」「研究室」が開いている', max: 1, cost: () => 3 },
  { id: 'omen', name: '曙光の導き', desc: '夜明けで得る曙光+15%', max: 10, cost: (l) => 3 + 2 * l },
];
export const STAR = Object.fromEntries(STARS.map((c) => [c.id, c]));
export const NIGHT_COST = 1000; // 夜が1つ進むごとに、修復に必要な量が何倍になるか

// お題: いつも2つ出ている小さな目標。達成すると資源45秒ぶんと経験。10個ごとに星のかけら
export const QUESTS = {
  own: (q) => `${EQ[q.arg].name}を${q.goal}個に`, tap: () => 'みんなでタップする', fish: () => '星つりで何か釣る', triple: () => '三重連携を決める', skill: () => '特技を使う', up: () => '強化を手に入れる', crit: () => '会心を出す', hot: () => '熱気を最大にする', event: () => 'イベントを成功させる',
};
// 太陽の急所: 光る所をねらって押す。5回続けるごとに金色(3倍)になる
export const SPOT = { taps: 10, gold: 3, every: 5, wait: 550, keep: 3600 };
// 夜空の気まぐれ: ときどき空もようが変わり、しばらくの間だけ得な遊び方が変わる
export const SKIES = [
  { id: 'orerain', name: '鉱石の雨', desc: '鉱石の生産×3', tip: '採掘の設備と役割が得', line: 'ore', mul: 3 },
  { id: 'gearwind', name: '歯車日和', desc: '部品の生産×3', tip: '生産の設備と役割が得', line: 'parts', mul: 3, need: 'parts' },
  { id: 'starnear', name: '星の近い夜', desc: '知識の生産×3', tip: '研究の設備と役割が得', line: 'know', mul: 3, need: 'know' },
  { id: 'thunder', name: '雷雲', desc: '会心の確率+20%', tip: '連打が得', crit: 0.2 },
  { id: 'market', name: '月の市', desc: '設備の値段−35%', tip: '設備のまとめ買いが得', cost: 0.65 },
  { id: 'hotnight', name: '熱い夜', desc: 'タップ×4', tip: '連打が得', tap: 4 },
];
export const SKY = Object.fromEntries(SKIES.map((x) => [x.id, x])), SKY_SEC = 60;
// 実績帳: 部屋のみんなで集める。夜が変わっても残り、1つごとに全生産+3%
export const ACH_BONUS = 0.03;
export const ACHS = [
  ['tap', [[300, 'はじめの一歩'], [6000, '働き者たち'], [60000, '休まない指']], (n) => `みんなで${n}回タップ`],
  ['buy', [[100, '町工場'], [2000, '大工場'], [12000, '機械の都']], (n) => `設備を合計${n}個買う`],
  ['chest', [[5, '箱あけ係'], [60, '宝さがし'], [300, '宝物庫']], (n) => `宝箱を${n}個あける`],
  ['gold', [[1, '金ぴか'], [25, '強運の部屋']], (n) => `金か虹の宝箱を${n}回あてる`],
  ['hyper', [[1, '一撃'], [60, '一撃の達人']], (n) => `超会心を${n}回出す`],
  ['fever', [[3, '熱い夜'], [80, '眠れない夜']], (n) => `フィーバーを${n}回起こす`],
  ['triple', [[3, '息が合う'], [100, '以心伝心']], (n) => `三重連携を${n}回決める`],
  ['event', [[3, '力を合わせて'], [50, '最高の仲間']], (n) => `全員イベントを${n}回成功`],
  ['perfect', [[1, '名探偵']], () => '灯りの暗号を1人で全問正解'],
  ['beast', [[1, '獣よけ'], [30, '獣つかい']], (n) => `夜の獣を${n}回追い払う`],
  ['fish', [[5, 'つり人見習い'], [60, '夜のつり人'], [400, '星つりの達人']], (n) => `星つりで${n}回つる`],
  ['dex', [[10, 'ものしり'], [25, '夜空の博士'], [42, '図鑑、完成!']], (n) => `図鑑を${n}種類うめる`],
  ['help', [[1, '助け合い'], [20, '頼れる仲間']], (n) => `仲間の大物を${n}回手伝う`],
  ['spot', [[20, '目のいい人'], [600, '百発百中']], (n) => `太陽の急所に${n}回当てる`],
  ['quest', [[5, '頼まれ上手'], [120, 'なんでも屋']], (n) => `お題を${n}個達成`],
  ['dawn', [[1, '最初の朝'], [5, '朝を呼ぶ者']], (n) => `夜明けを${n}回むかえる`],
].flatMap(([key, a, text]) => a.map(([goal, name]) => ({ id: key + goal, key, goal, name, desc: text(goal.toLocaleString('ja-JP')) })));
// フィーバー: みんなのタップでゲージがたまり、満タンで始まる。need=1人あたりのタップ数
export const FEVER = { need: 260, sec: 15, tap: 3, all: 1.5 };
// 宝箱: 必ず何かが出る。sec=もらえる資源(何秒ぶんか)。金以上が6個続けて出ない時は、7個目で必ず金以上
export const CHESTS = [
  { name: '銅の宝箱', win: '小当たり', p: 0.62, sec: 8, xp: 2 }, { name: '銀の宝箱', win: '中当たり', p: 0.26, sec: 25, xp: 5 },
  { name: '金の宝箱', win: '大当たり!', p: 0.1, sec: 80, xp: 12 }, { name: '虹の宝箱', win: '超大当たり!!', p: 0.02, sec: 200, xp: 30 },
];
export const CHEST_LUCK = 6, CHEST_MS = 90000;
export const CRIT = 8, CRIT_BIG = 50, CRIT_BIG_P = 1 / 15; // 会心の倍率、超会心の倍率、会心のうち超会心になる割合
export const HOT_GAIN = 0.012, HOT_MUL = 1.5; // 熱気: 休まずタップすると、タップが最大2.5倍になる
export const STAMPS = ['それな', 'わかる', '草', 'おつかれ', 'いいね!', 'すごい!', 'ただいま', '離席するね'];
export const HAND_MS = 45000; // 45秒以内に何か押した人だけを、投票や全員イベントの「待つ相手」に数える
export const ACTIVE_MS = 300000; // 5分さわらなくても「遊んでいる人」として数える(だべりながら遊べるように)
export const SKILL_CD = 45, CHAIN_SEC = 12, ROLE_CD = 20, VOTE_SEC = 25;
export const ASSIST_SEC = 20, VOTE_AUTO = 240, INVITE_SEC = 150; // 手が止まってから助手が進めるまで / 投票を助手が決めるまで / イベントの誘いが残る時間
