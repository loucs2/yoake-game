// 進行シミュレーション。本物のゲーム本体を、早送りの時計で動かす
//   node tools/sim.js              1人・4人・9人 × 各3回
//   node tools/sim.js --nights 4   周回も調べる
//   node tools/sim.js --calibrate  修復に必要な量の表を作り直す
import fs from 'node:fs';
import { Room } from '../server/engine.js';
import { Bot } from './policy.js';
import { RES, SECTIONS, LENGTHS, schedule } from '../shared/data.js';
import { STEP_COST, STEP_COST_SHORT } from '../shared/steps.js';
import { canBuy } from '../shared/calc.js';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : (process.argv[i + 1] ?? true); };
export const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// 「買える物」=設備・強化・歯車。「選べる事」=投票・遠征・個人の選択。タップ・注ぐ・特技・配電盤は数えない(いつでもできるため)
export function hasChoice(s, rt, now) {
  if (s.vote || Object.values(s.players).some((p) => p.offer)) return true;
  if (s.un.exp && s.exp.active.length < (s.sec >= 5 ? 2 : 1)) return true;
  return canBuy(s, rt.cost);
}

export function simulate({ players = 1, seed = 1, nights = 1, bot = {}, maxMin = 400, calibrate = null, len = 'long', idle = 0, start = 1.7e12 }) {
  const DT = 250; let now = start;
  const R = Room.create('sim', 'sim', now, seed, len), rng = mulberry(seed * 7919 + players);
  const bots = [];
  for (let i = 0; i < players; i++) { const id = 'p' + i; R.addPlayer(id, 't' + i, 'ボット' + i, now); R.setOnline(id, true, now); if (i >= idle) bots.push([id, new Bot(i, rng, bot)]); }
  const st = { steps: [], nights: [], firstUp: null, gapMax: 0, gapAt: 0, trace: [], errors: 0 };
  let gap = 0, night = 1, t0 = now, stepAt = 0, lastKey = '';
  const key = () => R.s.night.n + '/' + R.s.sec + '/' + R.s.step;
  while (now - t0 < maxMin * 60000) {
    now += DT; R.tick(now);
    const s = R.s;
    if (calibrate && s.sec < 8) calibrate(R, s, (now - t0) / 60000);
    if (key() !== lastKey) { if (lastKey) st.steps.push({ night, sec: s.sec, step: s.step, t: (now - t0) / 60000 }); lastKey = key(); }
    if (now - t0 <= 1800e3) { if (hasChoice(s, R.rt, now)) gap = 0; else { gap += DT / 1000; if (gap > st.gapMax) { st.gapMax = gap; st.gapAt = (now - t0) / 1000; } } }
    for (const [id, b] of bots) for (const a of b.decide(R.s, R.rt, R.s.players[id], now, DT / 1000)) {
      const r = R.act(id, a, now); if (!r.ok && (r.err === 'bad' || r.err === 'unknown')) st.errors++;
      if (st.firstUp === null && r.ok && a.a === 'up') st.firstUp = (now - t0) / 1000;
    }
    for (const f of R.fx) if (f.k === 'dawn') { st.nights.push({ n: s.night.n, min: s.time / 60, stars: f.got, type: s.night.type }); }
    R.fx.length = 0;
    if (R.s.night.n !== night) { night = R.s.night.n; }
    if (st.nights.length >= nights) break;
    if ((now - t0) % 300000 === 0) st.trace.push([(now - t0) / 60000, ...RES.map((k) => R.rt.rate[k].log10().toFixed(1)), R.s.sec + '-' + R.s.step, 'B' + R.s.beast.lv, 'M' + R.s.recast.melted].join(' '));
  }
  st.room = R; return st;
}

function calibrateTable(len) {
  const TAB = len === 'short' ? STEP_COST_SHORT : STEP_COST;
  // 4人の中くらいの腕前で遊ばせ、各段階が目標の時刻に終わるように必要量を決める。
  // 目標の40秒前まで必要量を「無限」にしておき、その時の持ち物と生産力から決める。複数回の中央値をとる
  const ends = Array.from({ length: 40 }, (_, i) => schedule(Math.floor(i / 5), i % 5 + 1, LENGTHS[len].len) / 60);
  const N = Number(arg('--seeds', 5)), all = [];
  const round = (x) => { if (x <= 0) return 0; const e = Math.pow(10, Math.max(0, Math.floor(Math.log10(x)) - 1)); return Math.round(x / e) * e; };
  for (let k = 0; k < N; k++) {
    const mine = []; let i = -1;
    TAB.length = 0; for (let q = 0; q < 8; q++) TAB.push(Array.from({ length: 5 }, () => [1e300, 1e300, 1e300]));
    const hook = (R, s, min) => {
      const j = s.sec * 5 + s.step;
      if (j !== i) { i = j; (TAB[s.sec] ??= [])[s.step] = [1e300, 1e300, 1e300]; }
      if (mine[i] || min < ends[i] - 0.7 * LENGTHS[len].len) return;
      s.load = 0;
      const m = R.rt.pour, v = RES.map((r) => (s.un[r] ? s.res[r].add(R.rt.rate[r].add(R.rt.taps[r].mul(8)).mul(40)).num() / m : 0));
      mine[i] = i === 0 ? [v[0] * m, 0, 0] : v; TAB[s.sec][s.step] = mine[i];
    };
    const st = simulate({ players: 4, seed: 100 + k, maxMin: 260, calibrate: hook, len });
    if (process.argv.includes('--trace') && !k) console.log(st.trace.join('\n'));
    all.push(mine); console.log('調整', k + 1, st.nights[0]?.min.toFixed(1) + '分');
  }
  let prev = [0, 0, 0]; // 途中で必要量が減ると不自然なので、必ず前の段階以上にする
  return ends.map((e, i) => { const r = RES.map((_, q) => round(all.map((a) => a[i][q]).sort((a, b) => a - b)[N >> 1])).map((x, q) => Math.max(x, round(prev[q] * 1.1))); prev = r; console.log(`区画${Math.floor(i / 5) + 1}-${i % 5 + 1} 目標${e.toFixed(1)}分`, r.map((x) => x.toExponential(1)).join(' ')); return r; });
}

if (process.argv[1]?.endsWith('sim.js')) {
  if (process.argv.includes('--calibrate')) {
    const len = arg('--len', 'long'), rows = calibrateTable(len), show = (T, name) => 'export const ' + name + ' = [\n' + T.map((x, i) => '  [' + x.map((r) => '[' + r.map((v) => (v >= 1e6 ? Number(v.toPrecision(3)).toExponential() : v)).join(', ') + ']').join(', ') + '], // ' + SECTIONS[i].name).join('\n') + '\n];\n';
    const mine = Array.from({ length: 8 }, (_, i) => rows.slice(i * 5, i * 5 + 5)), was = await import('../shared/steps.js?x'); // もう片方の表はそのまま残す
    fs.writeFileSync(new URL('../shared/steps.js', import.meta.url), '// 修復に必要な量 [鉱石, 部品, 知識]。tools/sim.js --calibrate [--len short] で作った表\n// 「じっくり」(1周 約2時間)\n' + show(len === 'short' ? was.STEP_COST : mine, 'STEP_COST') + '// 「さくっと」(1周 約1時間)\n' + show(len === 'short' ? mine : was.STEP_COST_SHORT, 'STEP_COST_SHORT'));
  } else {
    const nights = Number(arg('--nights', 1)), seeds = Number(arg('--seeds', 3)), only = arg('--players', null), len = arg('--len', 'long'), L = LENGTHS[len].len;
    let bad = 0;
    for (const n of only ? [Number(only)] : [1, 4, 9]) for (let k = 1; k <= seeds; k++) {
      const a = Date.now(), st = simulate({ players: n, seed: k, nights, len, maxMin: 260 * nights });
      const m = st.nights[0]?.min ?? NaN, ok = m >= 90 * L && m <= 150 * L && st.gapMax < 60 && st.firstUp <= 30 && !st.errors; if (!ok) bad++;
      const secs = st.steps.filter((x) => x.night === 1 && x.step === 0).map((x) => x.t.toFixed(0)).join('/');
      if (process.argv.includes('--short')) { console.log(ok ? 'OK' : 'NG', n, m.toFixed(0), 'gap', st.gapMax.toFixed(0) + '@' + (st.gapAt / 60).toFixed(1), secs, '|', st.nights.map((x) => x.min.toFixed(0) + '(' + x.stars + ')').join(' ')); continue; }
      console.log(`${ok ? '合格' : '不合格'} ${n}人 乱数${k}: 1周 ${m.toFixed(1)}分 | 区画の完了(分) ${secs} | 最初の強化 ${st.firstUp?.toFixed(0)}秒 | 買う・選ぶが無い最長 ${st.gapMax.toFixed(0)}秒 | 不正 ${st.errors}${nights > 1 ? ' | 周回 ' + st.nights.map((x) => `${x.min.toFixed(0)}分(曙光${x.stars})`).join(' ') : ''} [計算${((Date.now() - a) / 1000).toFixed(0)}秒]`);
      if (process.argv.includes('--trace')) console.log(st.trace.join('\n'));
    }
    if (bad) { console.log(`不合格 ${bad}件`); process.exit(1); } else console.log(`すべて目標(${120 * L}分±25%、空白60秒未満、最初の強化30秒以内)に収まりました`);
  }
}
