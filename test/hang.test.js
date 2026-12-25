// だべりながら遊ぶための仕組み: 星つり・助手・会話・誘い・説明
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, ACTIONS } from '../server/engine.js';
import { viewOf } from '../server/server.js';
import { ACHS, RES, HAND_MS, INVITE_SEC, VOTE_AUTO, SKIES, LENGTHS } from '../shared/data.js';
import { FISH, FISHES, RANKS, FISH_HOLD } from '../shared/fish.js';
import { TALKS } from '../shared/talk.js';
import { SHAPES } from '../public/js/fishart.js';
import { B } from '../shared/big.js';

const T0 = 1.8e12;
const room = (n = 1, len = 'short', seed = 5) => { const R = Room.create('a1', 'てすと', T0, seed, len); for (let i = 0; i < n; i++) { R.addPlayer('p' + i, 't' + i, '人' + i, T0); R.setOnline('p' + i, true, T0); } R.tick(T0); return R; };
const go = (R, from, sec, touch = []) => { for (let t = 250; t <= sec * 1000; t += 250) { R.tick(from + t); for (const id of touch) R.s.players[id].act = from + t; } return from + sec * 1000; };
const open = (R) => { Object.assign(R.s.un, { parts: true, know: true, skill: true, event: true }); Object.assign(R.s, { nextEvent: 1e9, nextSky: 1e9, nextChest: 1e9 }); for (const k of ['o1', 'p1', 'k1']) R.s.eq[k] = 10; };
const bite = (R, id, fish, now) => { R.s.players[id].fish = { n: 77, at: now, id: fish, big: FISHES[fish].rank >= 3, help: {} }; };

test('データ: 釣れる物・話題・実績がそろっている', () => {
  assert.equal(FISH.length, 42); assert.equal(new Set(FISH.map((x) => x.id)).size, 42); assert.equal(new Set(FISH.map((x) => x.name)).size, 42);
  for (const x of FISH) { assert.ok(SHAPES.includes(x.shape), x.id); assert.ok(x.note && x.cm > 0 && RANKS[x.rank]); if (x.sky) assert.ok(SKIES.some((s) => s.id === x.sky), x.sky); }
  for (let r = 0; r < 5; r++) assert.ok(FISH.some((x) => x.rank === r)); assert.ok(FISH.some((x) => x.rank === 0 && !x.sec && !x.sky));
  assert.ok(Math.abs(RANKS.reduce((a, r) => a + r.p, 0) - 1) < 1e-9); assert.equal(new Set(TALKS.map((x) => x.q)).size, TALKS.length); for (const x of TALKS) assert.equal(!!x.a, !!x.b);
  assert.equal(new Set(ACHS.map((a) => a.id)).size, ACHS.length); assert.ok(LENGTHS.short.len < LENGTHS.long.len);
});
test('星つり: かかるまで上げられず、上げると資源と図鑑が増える。全生産もずっと増える', () => {
  const R = room(1); open(R); let t = go(R, T0, 1); const f = R.s.players.p0.fish; assert.ok(f && !f.id); assert.equal(R.act('p0', { a: 'reel', n: f.n }, t).err, 'early');
  bite(R, 'p0', 'f1', t); assert.equal(R.act('p0', { a: 'reel', n: 1 }, t).err, 'gone'); const had = R.s.res.ore, rate = R.rt.rate.ore; assert.ok(R.act('p0', { a: 'reel', n: 77 }, t).ok);
  assert.ok(R.s.res.ore.gt(had)); assert.equal(R.s.dex.f1.n, 1); assert.equal(R.s.dex.f1.who, '人0'); assert.ok(Math.abs(R.rt.rate.ore.div(rate).num() - 1.02) < 0.001); assert.equal(R.act('p0', { a: 'reel', n: 77 }, t).ok, false); assert.equal(R.s.players.p0.fish.id, null);
});
test('星つり: 放っておくと助手が上げる。自分で上げた時の半分', () => {
  const amt = (hand) => { const R = room(1); open(R); let t = go(R, T0, 1); R.s.dex.f1 = { n: 1, cm: 999, who: 'x' }; R.refresh(t); bite(R, 'p0', 'f1', t); R.fx = []; if (hand) R.act('p0', { a: 'reel', n: 77 }, t); else go(R, t, FISH_HOLD + 1); const f = R.fx.find((x) => x.k === 'catch'); assert.equal(f.hand, hand); return f.got.ore.num(); };
  assert.ok(Math.abs(amt(true) / amt(false) - 2) < 0.05);
});
test('星つり: 大物は仲間が1人1回手伝え、もらえる量が増える。小物は手伝えない', () => {
  const R = room(3); open(R); const t = go(R, T0, 1); bite(R, 'p0', 'f1', t); assert.equal(R.act('p1', { a: 'help', who: 'p0' }, t).ok, false); bite(R, 'p0', 'f36', t);
  assert.equal(R.act('p0', { a: 'help', who: 'p0' }, t).ok, false); assert.ok(R.act('p1', { a: 'help', who: 'p0' }, t).ok); assert.equal(R.act('p1', { a: 'help', who: 'p0' }, t).ok, false); R.fx = []; R.act('p0', { a: 'reel', n: 77 }, t); assert.equal(R.fx.find((x) => x.k === 'catch').help, 1); assert.equal(R.s.tot.help, 1);
});
test('星つり: 珍しさは決めた確率どおり。空や区画の条件も守る', () => {
  const R = room(1); open(R); R.s.sec = 7; const p = R.s.players.p0, n = [0, 0, 0, 0, 0], N = 30000; for (let i = 0; i < N; i++) { p.fish = { n: i, at: 0, id: null, help: {} }; R.bite(p, p.fish, T0); const x = FISHES[p.fish.id]; assert.equal(x.sky, null); n[x.rank]++; }
  for (let k = 1; k < 5; k++) { const want = RANKS[k].p * (1 + 0.05 * p.lv) * N; assert.ok(Math.abs(n[k] - want) < 4.5 * Math.sqrt(want), `${k}: ${n[k]} / ${want}`); }
  R.s.sec = 0; for (let i = 0; i < 3000; i++) { R.bite(p, p.fish, T0); assert.equal(FISHES[p.fish.id].sec, 0); } R.s.sky = { id: 'orerain', end: T0 + 1e6 }; let got = false; for (let i = 0; i < 300; i++) { R.bite(p, p.fish, T0); got ||= p.fish.id === 'f24'; } assert.ok(got);
});
test('画面には、何がかかったかと引き継ぎコードを送らない', () => {
  const R = room(2); open(R); const t = go(R, T0, 1); bite(R, 'p0', 'f36', t); R.s.players.p0.fish.id = 'f36'; const v = JSON.stringify(viewOf(R)); assert.ok(!v.includes('"f36"')); assert.ok(!v.includes('"token"')); assert.equal(viewOf(R).players.p0.fish.bite, true);
});
test('助手: 手を止めると買い物と修復を進め、触っている間は使わない', () => {
  const R = room(1), own = () => JSON.stringify([R.s.eq, R.s.upg]); open(R); R.s.sec = 1; R.s.players.p0.guide = true; for (const k of RES) R.s.res[k] = B(5000); let t = T0, n0 = own(); for (let i = 0; i < 40; i++) { t += 1000; R.act('p0', { a: 'tap', n: 1 }, t); R.tick(t); } assert.equal(own(), n0); assert.equal(!!R.s.helper, false);
  t = go(R, t, 40); assert.equal(R.s.helper, true); assert.notEqual(own(), n0); for (const k of RES) assert.ok(R.s.res[k].gte(0)); R.act('p0', { a: 'tap', n: 1 }, t); go(R, t, 3); assert.equal(R.s.helper, false);
});
test('何もしなくても、装置の修復が進んでいく', () => {
  const R = room(2); for (const p of Object.values(R.s.players)) p.guide = true; go(R, T0, 1500); assert.ok(R.s.sec >= 1, `区画${R.s.sec}-${R.s.step}`);
});
test('会話: 長さ・見えない文字・連投をサーバーで防ぐ。記録は40件まで', () => {
  const R = room(2); assert.ok(R.act('p0', { a: 'say', text: '  や\u202eっほ\n\u0007ー ' }, T0).ok); assert.equal(R.s.chat[0].text, 'や っほ ー'); assert.ok(R.act('p0', { a: 'say', text: '😀'.repeat(200) }, T0).ok); assert.equal([...R.s.chat[1].text].length, 60);
  let ok = 0; for (let i = 0; i < 20; i++) if (R.act('p0', { a: 'say', text: 'a' + i }, T0 + i).ok) ok++; assert.equal(ok, 4); assert.ok(R.act('p1', { a: 'say', text: 'b' }, T0).ok); for (let i = 0; i < 80; i++) R.act('p0', { a: 'say', text: 'c' + i }, T0 + 20000 + i * 3000); assert.equal(R.s.chat.length, 40);
});
test('話題: 全員が答えると1回だけ資源。答えは変えられ、古い話題には答えられない', () => {
  const R = room(2); open(R); let t = go(R, T0, 1); assert.ok(R.s.talk); R.s.talk = { n: 9, i: 0, votes: {}, end: t + 1e6 }; assert.equal(R.act('p0', { a: 'talk', n: 8, v: 0 }, t).ok, false); assert.equal(R.act('p0', { a: 'talk', n: 9, v: 2 }, t).ok, false); assert.ok(R.act('p0', { a: 'talk', n: 9, v: 0 }, t).ok); R.fx = []; t = go(R, t, 1); assert.ok(!R.fx.some((f) => f.k === 'talkDone')); R.act('p0', { a: 'talk', n: 9, v: 1 }, t); R.act('p1', { a: 'talk', n: 9, v: 1 }, t); t = go(R, t, 2); const d = R.fx.filter((f) => f.k === 'talkDone'); assert.equal(d.length, 1); assert.equal(d[0].same, true);
  const seen = new Set(); for (let i = 0; i < 25; i++) { t += 5000; assert.ok(R.act('p0', { a: 'nexttalk' }, t).ok); assert.ok(!seen.has(R.s.talk.i)); seen.add(R.s.talk.i); } assert.equal(R.act('p1', { a: 'nexttalk' }, t + 10).ok, false);
});
test('イベントは勝手に始まらない。誘いを放っておくと助手が片付け、好きな時に始めることもできる', () => {
  const R = room(2); open(R); const pick = R.pick.bind(R); R.pick = (a) => (a.includes('meteor') ? 'mole' : pick(a)); R.s.nextEvent = 0; let t = go(R, T0, 1); assert.equal(R.s.invite.type, 'mole'); R.fx = []; t = go(R, t, INVITE_SEC + 1); assert.equal(R.s.event, null); assert.ok(R.fx.some((f) => f.k === 'robotEvent')); R.s.invite = null; R.s.nextEvent = 1e9;
  assert.ok(R.act('p0', { a: 'play', k: 'valve' }, t).ok); assert.equal(R.s.event.type, 'valve'); assert.ok(!JSON.stringify(viewOf(R)).includes('secret')); assert.equal(R.act('p0', { a: 'play', k: 'code' }, t).ok, false); R.s.event = null; assert.equal(R.act('p0', { a: 'play', k: 'code' }, t + 1000).err, 'wait'); assert.ok(R.act('p0', { a: 'play', k: 'code' }, t + 91000).ok);
});
test('新しいイベント3種: 正しく押せば成功し、だれも押さなければ成功しない', () => {
  for (const type of ['mole', 'code', 'valve']) for (const good of [true, false]) {
    const R = room(2); open(R); let t = go(R, T0, 1); R.act('p0', { a: 'play', k: type }, t); const e = R.s.event; R.fx = [];
    for (let i = 0; i < 1500 && R.s.event === e; i++) { t += 50; R.tick(t); const u = t - e.start; for (const id of ['p0', 'p1']) { R.s.players[id].act = t; if (!good || u < 0 || R.s.event !== e) continue;
      if (type === 'mole') { const j = e.m.findIndex((x, k) => !x[2] && !(k in e.hit) && u > x[0] + 50 && u < x[0] + 1400); if (j >= 0) R.act(id, { a: 'hit', j }, t); }
      if (type === 'code') { const r = e.r.findIndex((x) => u > x.go && u < x.to); if (r >= 0) R.act(id, { a: 'hit', k: e.r[r].k[(e.pos[id] || [0, 0, 0])[r]] }, t); }
      if (type === 'valve' && e.pop === null && 100 * (Math.max(0, u - e.rs) / 8000) ** 1.3 > e.secret - 4) R.act(id, { a: 'hit', lag: 0 }, t); } }
    const end = R.fx.find((f) => f.k === 'eventEnd'); assert.ok(end, type); assert.equal(!!end.win, good && end.c > 0.5, `${type} ${good} ${end.c}`); if (good) assert.ok(end.c > 0.5, `${type} ${end.c}`);
  }
});
test('投票は、だれも選ばなければ助手が決めて先へ進む', () => { const R = room(1); R.offerCards(T0); assert.ok(R.s.vote); go(R, T0, VOTE_AUTO + 2); assert.equal(R.s.vote, null); assert.equal(R.s.cards.length, 1); });
test('初めての説明: 全員が読むまで始まらない。返事が無くても45秒で進み、読んだ人には二度出ない', () => {
  const R = room(2); open(R); for (const p of Object.values(R.s.players)) { p.guide = true; p.saw = { fish: 1, talk: 1 }; } let t = go(R, T0, 1, ['p0', 'p1']); R.act('p0', { a: 'play', k: 'mole' }, t); t = go(R, t, 5, ['p0', 'p1']); assert.equal(R.s.event, null); assert.equal(R.s.guide.k, 'mole'); R.act('p0', { a: 'saw', k: 'mole' }, t); t = go(R, t, 2, ['p0', 'p1']); assert.equal(R.s.event, null); R.act('p1', { a: 'saw', k: 'mole' }, t); t = go(R, t, 1, ['p0', 'p1']); assert.equal(R.s.event?.type, 'mole'); assert.ok(R.s.event.start > t); R.s.event = null;
  t += 100000; R.act('p0', { a: 'play', k: 'code' }, t); t = go(R, t, 44, ['p0', 'p1']); assert.equal(R.s.event, null); go(R, t, 3, ['p0', 'p1']); assert.equal(R.s.event?.type, 'code'); assert.equal(R.s.players.p1.saw.code, 1);
});
test('席を外した人の説明は20秒で切り上げ、その人には次の時にもう一度出す', () => {
  const R = room(2); open(R); for (const p of Object.values(R.s.players)) { p.guide = true; p.saw = { fish: 1, talk: 1 }; } R.s.players.p0.saw.mole = 1; let t = go(R, T0, 60, ['p0']); R.act('p0', { a: 'play', k: 'mole' }, t); assert.equal(R.s.guide.k, 'mole'); t = go(R, t, 18, ['p0']); assert.equal(R.s.event, null); go(R, t, 4, ['p0']); assert.equal(R.s.event?.type, 'mole'); assert.equal(R.s.players.p1.saw.mole, undefined);
});
test('離れている人は待たない: 45秒さわっていない人がいても、全員点火や投票はすぐ決まる', () => { const R = room(3); let t = T0 + HAND_MS + 1000; R.s.players.p0.act = t; R.tick(t); assert.equal(R.crewNow.humans, 3); R.offerCards(t); assert.ok(R.act('p0', { a: 'vote', id: R.s.vote.id, i: 0 }, t).ok); assert.equal(R.s.vote, null); });
test('空もようは1分で戻り、前と同じ物は続かない', () => { const R = room(1); open(R); let t = T0, was = null; for (let i = 0; i < 12; i++) { R.s.nextSky = 1e-9; t = go(R, t, 1); const k = R.s.sky?.id; assert.ok(k); assert.notEqual(k, was); was = k; assert.ok(R.s.buffs.some((b) => b.id === 'sky')); t = go(R, t, 61); assert.equal(R.s.sky, null); assert.ok(!R.s.buffs.some((b) => b.id === 'sky')); } });
test('前の版の記録には新しい項目が補われ、「じっくり」のまま続く', () => { const o = JSON.parse(room(1, 'long').save()); for (const k of ['dex', 'chat', 'talk', 'invite', 'ach', 'tot', 'len', 'sky', 'going']) delete o[k]; const R = Room.load(JSON.stringify(o)); R.setOnline('p0', true, T0); go(R, T0, 60); assert.equal(R.s.len, 'long'); assert.deepEqual(R.s.dex, {}); assert.ok(R.act('p0', { a: 'say', text: 'ただいま' }, T0 + 60000).ok); });
test('消した仕組みの命令は残っていない', () => { for (const k of ['job', 'jobskip']) assert.equal(Object.hasOwn(ACTIONS, k), false); });
test('勝手に起こる物の説明は、1分に1つまで。自分で始めた遊びの説明はすぐ出る', () => {
  const R = room(1); open(R); const p = R.s.players.p0; p.guide = true; let t = go(R, T0, 1, ['p0']); assert.equal(R.teach('fish', t), true); R.act('p0', { a: 'saw', k: 'fish' }, t); t = go(R, t, 4, ['p0']); assert.equal(R.s.guide, null); assert.equal(R.teach('chest', t), true); assert.equal(R.s.guide, null);
  R.act('p0', { a: 'play', k: 'mole' }, t); assert.equal(R.s.guide.k, 'mole'); R.act('p0', { a: 'saw', k: 'mole' }, t); t = go(R, t, 62, ['p0']); R.s.guide = null; R.s.event = null; R.teach('chest', t); assert.equal(R.s.guide.k, 'chest');
});
