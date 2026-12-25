import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, cleanName } from '../server/engine.js';
import { RES, EQUIP, UPGRADES } from '../shared/data.js';
import { B } from '../shared/big.js';

const T0 = 1.8e12;
function room(n = 1) { const R = Room.create('a1', 'てすと', T0, 5); for (let i = 0; i < n; i++) { R.addPlayer('p' + i, 't' + i, '人' + i, T0); R.setOnline('p' + i, true, T0); } R.tick(T0); return R; }
const run = (R, from, sec) => { for (let t = 200; t <= sec * 1000; t += 200) { R.tick(from + t); for (const p of R.members()) if (p.online) p.act = from + t; } return from + sec * 1000; };
const snap = (R) => { const { last, seed, ...o } = JSON.parse(R.save()); void last; void seed; return JSON.stringify(o); };

test('タップ→設備→自動生産→強化と進む', () => {
  const R = room(); for (let i = 0; i < 3; i++) assert.ok(R.act('p0', { a: 'tap', n: 8 }, T0 + i * 1000).ok);
  assert.ok(R.s.res.ore.gte(24)); assert.ok(R.act('p0', { a: 'buy', id: 'o1', n: 1 }, T0 + 3000).ok);
  const a = R.s.res.ore; R.tick(T0 + 3000); R.tick(T0 + 5000); assert.ok(R.s.res.ore.gt(a));
  R.s.res.ore = B(100); assert.ok(R.act('p0', { a: 'up', id: 't1' }, T0 + 5000).ok); assert.equal(R.rt.taps.ore.gte(2), true);
});
test('不正な命令はすべて拒否し、状態を変えない', () => {
  const R = room(); R.s.un = { ore: true, parts: true, know: true, skill: true, event: true, exp: true, power: true, gears: true, drones: true, heat: true, recast: true, beast: true };
  R.s.res = { ore: B(50), parts: B(50), know: B(50) }; R.refresh(T0); const before = snap(R);
  const bad = [null, 5, 'x', {}, { a: 'nope' }, { a: '__proto__' }, { a: 'constructor' }, ...[0, -1, 1.5, 31, 1e9, NaN, Infinity, '5', null, [3], {}].map((n) => ({ a: 'tap', n })),
    ...[0, -5, 1.5, 1001, 'MAX', NaN, null].map((n) => ({ a: 'buy', id: 'o1', n })), { a: 'buy', id: 'o9', n: 1 }, { a: 'buy', id: '__proto__', n: 1 }, { a: 'buy', id: 'toString', n: 1 }, { a: 'buy', id: 'o1', n: 1000 }, { a: 'buy', id: 'o6', n: 1 },
    { a: 'up', id: 'g8' }, { a: 'up', id: 'constructor' }, { a: 'up' }, { a: 'role', r: 'king' }, { a: 'role', r: 'ore' }, { a: 'vote', id: 1, i: 0 }, { a: 'perk', i: 0 }, { a: 'hit', n: 1 }, { a: 'exp', i: 99 }, { a: 'exp', i: -1 },
    { a: 'power', k: 'ore', d: 5 }, { a: 'power', k: 'x', d: 1 }, { a: 'power', k: 'ore', d: -1 }, { a: 'gearBuy' }, { a: 'gearMove', from: 0, to: 1 }, { a: 'gearMove', from: 0, to: 0 }, { a: 'gearMove', from: -1, to: 99 }, { a: 'gearDrop', i: 3 },
    { a: 'drone', i: 7, job: 'tap' }, { a: 'drone', i: 0, job: 'hack' }, { a: 'heat', lv: 9 }, { a: 'heat', lv: '1' }, { a: 'cool', n: -4 }, { a: 'recast' }, { a: 'star', id: 'mem' }, { a: 'star', id: 'valueOf' }, { a: 'stamp', i: 77 }, { a: 'reel', n: 1 }, { a: 'reel' }, { a: 'help', who: 'p0' }, { a: 'help', who: '__proto__' }, { a: 'say' }, { a: 'say', text: 5 }, { a: 'say', text: ' \u200b\n ' }, { a: 'talk', n: 1, v: 0 }, { a: 'play' }, { a: 'play', k: 'trade' }, { a: 'play', k: 'constructor' }, { a: 'saw', k: 'A1' }, { a: 'saw', k: 5 }, { a: 'rename', name: 5 }, { a: 'rename', name: '   ' }];
  for (const m of bad) { const r = R.act('p0', m, T0); assert.equal(r.ok, false, JSON.stringify(m)); }
  assert.equal(R.act('nobody', { a: 'tap', n: 1 }, T0).ok, false); assert.equal(snap(R), before);
});
test('1人のタップは毎秒12回まで。何台つないでも1人分', () => {
  const R = room(); let t = T0; for (let i = 0; i < 200; i++) { t += 50; R.act('p0', { a: 'tap', n: 30 }, t); } // 10秒間に6000回分を送る
  assert.ok(R.s.players.p0.run.taps <= 24 + 12 * 10 + 1, String(R.s.players.p0.run.taps));
});
test('資源は負にならず、同時に買っても足りない分は断る', () => {
  const R = room(9); R.s.res.ore = B(10); const ok = R.members().filter((p) => R.act(p.id, { a: 'buy', id: 'o1', n: 1 }, T0).ok).length; assert.equal(ok, 1); assert.ok(R.s.res.ore.gte(0)); assert.equal(R.s.eq.o1, 1);
});
test('修復で新要素が順に開き、導きの投票は全員そろうと即決する', () => {
  const R = room(3); let t = T0; const opened = []; let sawLord = false;
  for (let i = 0; i < 40 && !R.s.dawn; i++) {
    for (const k of RES) R.s.res[k] = B('1e60'); let g = 0; const key = R.s.sec * 5 + R.s.step;
    while (R.s.sec * 5 + R.s.step === key && g++ < 40) R.act('p0', { a: 'pour' }, t); t = run(R, t, 0.4);
    if (R.s.ignite) { for (const p of ['p0', 'p1', 'p2']) assert.ok(R.act(p, { a: 'ignite' }, t).ok); }
    for (let q = 0; R.s.beast.fight && q < 400; q++) { sawLord ||= R.s.beast.fight.id === 'lord'; for (const p of R.members()) R.act(p.id, { a: 'tap', n: 8 }, t); t = run(R, t, 0.4); }
    for (const f of R.fx) if (f.k === 'section') opened.push(f.key); R.fx.length = 0;
    if (R.s.vote?.kind === 'card') { const v = R.s.vote; assert.equal(v.opts.length, 3); R.act('p0', { a: 'vote', id: v.id, i: 1 }, t); R.act('p1', { a: 'vote', id: v.id, i: 1 }, t); assert.equal(R.s.vote?.id, v.id); R.act('p2', { a: 'vote', id: v.id, i: 0 }, t); assert.notEqual(R.s.vote?.id, v.id); assert.equal(R.s.cards.at(-1).id, v.opts[1]); }
  }
  assert.deepEqual(opened, ['exp', 'power', 'beast', 'gears', 'drones', 'heat', 'recast', 'dawn']); assert.ok(R.s.stars > 0); assert.ok(sawLord); assert.equal(R.s.vote.kind, 'keep');
  const keep = R.s.vote.opts[0]; for (const p of ['p0', 'p1', 'p2']) R.act(p, { a: 'vote', id: R.s.vote.id, i: 0 }, t); assert.equal(R.s.vote.kind, 'night');
  const stars = R.s.stars; assert.ok(R.act('p0', { a: 'star', id: 'mem' }, t).ok); assert.equal(R.s.stars, stars - 2);
  for (const p of ['p0', 'p1', 'p2']) R.act(p, { a: 'vote', id: R.s.vote.id, i: 0 }, t); assert.equal(R.s.night.n, 2); assert.equal(R.s.sec, 0); assert.equal(R.s.star.mem, 1); assert.deepEqual(R.s.cards.map((c) => c.id), [keep]); assert.deepEqual([...R.s.order].sort(), [0, 1, 2, 3, 4, 5, 6, 7]); assert.deepEqual(R.s.order.slice(6), [6, 7]); assert.equal(R.s.dawn, null); assert.ok(R.rt.rate.ore.gte(0));
});
test('放置の人がいても投票と必要量が進む', () => {
  const R = room(4); R.refresh(T0); let t = T0;
  for (let i = 0; i < 1600; i++) { t += 200; R.tick(t); R.s.players.p0.act = t; } assert.equal(R.crewNow.humans, 1); R.s.vote = null; R.offerCards(t); const v = R.s.vote; assert.ok(R.act('p0', { a: 'vote', id: v.id, i: 0 }, t).ok); assert.equal(R.s.vote, null);
  for (let i = 0; i < 800; i++) { t += 200; R.tick(t); R.s.players.p0.act = t; } assert.equal(R.s.crewN, 1);
});
test('違う役割の特技が続くと三重連携。1人でも助手ロボが続く', () => {
  const R = room(3); R.s.un = { ore: true, parts: true, know: true, skill: true }; R.s.players.p1.role = 'parts'; R.s.players.p2.role = 'know'; R.refresh(T0);
  for (const p of ['p0', 'p1', 'p2']) assert.ok(R.act(p, { a: 'skill' }, T0 + 100).ok); assert.equal(R.s.buffs.find((b) => b.id === 'triple').all, 3); assert.equal(R.act('p0', { a: 'skill' }, T0 + 200).err, 'wait');
  const S = room(1); S.s.un = { ...R.s.un }; S.refresh(T0); S.act('p0', { a: 'skill' }, T0 + 100); run(S, T0, 6); assert.equal(S.s.buffs.find((b) => b.id === 'triple').all, 2);
});
test('全員イベントは人数に応じた量で、成功すると全員に効く', () => {
  for (const type of ['meteor', 'fuse', 'sync']) {
    const R = room(4); R.s.un = { ore: true, parts: true, know: true, skill: true, event: true }; R.s.eq.o1 = 5; const pick = R.pick.bind(R); R.pick = (a) => (a.includes('meteor') ? type : pick(a)); let t = T0 + 100; R.s.nextEvent = 0; R.tick(t); assert.equal(R.s.invite?.type, type); assert.equal(R.s.event, null); assert.ok(R.act('p0', { a: 'play' }, t).ok);
    for (let i = 0; i < 400 && !R.fx.some((f) => f.k === 'eventEnd'); i++) { t += 100; R.tick(t); const e = R.s.event; for (const p of R.members()) { p.act = t; if (!e || t < e.start) continue; if (type === 'sync') { const b = e.beats.find((x) => Math.abs(x - t) <= 50); if (b) R.act(p.id, { a: 'hit', lag: 0 }, t); } else R.act(p.id, { a: 'hit', n: 1, r: RES.find((k) => e.f?.[k] < e.goal) }, t); } }
    const end = R.fx.find((f) => f.k === 'eventEnd'); assert.ok(end?.win, type); assert.ok(R.s.buffs.some((b) => b.id === 'fest'));
  }
});
test('留守の間の生産: 10分までは100%、以後50%、12時間まで', () => {
  const gain = (sec) => { const R = room(); R.s.eq.o1 = 1; R.refresh(T0); R.setOnline('p0', false, T0); const a = R.s.res.ore; R.tick(T0 + sec * 1000); return R.s.res.ore.sub(a).num() / 0.5; };
  assert.ok(Math.abs(gain(300) - 300) < 1); assert.ok(Math.abs(gain(3600) - 2100) < 2); assert.ok(Math.abs(gain(1e6) - (600 + (43200 - 600) / 2)) < 5);
});
test('保存して読み直しても同じ。巨大な数でも壊れない', () => {
  const R = room(2); R.s.un = { ore: true, parts: true, know: true }; for (const e of EQUIP) R.s.eq[e.id] = 40000; for (const u of UPGRADES) R.s.upg[u.id] = 1; R.s.star = { mem: 5000 }; R.s.res.ore = B('9.9e4000'); let t = run(R, T0, 5);
  for (const k of RES) { assert.ok(Number.isFinite(R.s.res[k].m) && R.s.res[k].e > 1000); } const Q = Room.load(R.save()); for (const k of RES) assert.equal(Q.s.res[k].cmp(R.s.res[k]), 0); Q.setOnline('p0', true, t); t = run(Q, t, 2); assert.ok(Q.act('p0', { a: 'buy', id: 'o1', n: 'max' }, t).ok); assert.ok(!Q.save().includes('null,"parts"') && !Q.save().includes('NaN'));
});
test('名前の整形', () => { assert.equal(cleanName('  あい​う\n '), 'あいう'); assert.equal(cleanName('12345678901234'), '1234567890'); assert.equal(cleanName('\u0000'), ''); assert.equal(cleanName({}), ''); });
test('夜の主: 逃げられても朝は来る。勝つと曙光が増える', () => {
  const go = (fight) => { const R = room(1); R.s.sec = 7; R.s.step = 4; R.s.un = { ore: true, parts: true, know: true, skill: true }; R.refresh(T0); R.filled(T0); assert.equal(R.s.beast.fight.id, 'lord'); let t = T0; for (let i = 0; i < 400 && !R.s.dawn; i++) { t += 200; R.tick(t); R.s.players.p0.act = t; if (fight && R.s.beast.fight) R.hitBeast('ore', 5, t); } assert.ok(R.s.dawn); return R.s; };
  const a = go(false), b = go(true); assert.equal(a.lord, false); assert.equal(b.lord, true); assert.ok(b.stars > a.stars);
});

test('フィーバー: みんなのタップでたまり、満タンで始まって終わる', () => {
  const R = room(2); let t = T0; for (let i = 0; i < 200 && !R.s.buffs.some((b) => b.id === 'fever'); i++) { t += 1000; R.tick(t); R.act('p0', { a: 'tap', n: 10 }, t); R.act('p1', { a: 'tap', n: 10 }, t); }
  const f = R.s.buffs.find((b) => b.id === 'fever'); assert.ok(f); assert.ok(t - T0 >= 10000 && t - T0 <= 40000, `${(t - T0) / 1000}秒`); assert.equal(f.tap, 3); assert.equal(R.s.fever, 0);
  R.act('p0', { a: 'tap', n: 5 }, t); assert.equal(R.s.fever, 0); run(R, t, 17); assert.ok(!R.s.buffs.some((b) => b.id === 'fever'));
});
test('宝箱: 1人が開けると中身が入り、同じ箱は二度開かない。外れが続くと必ず金以上', () => {
  const R = room(2); R.s.un.parts = true; R.s.eq.o1 = 10; R.s.nextChest = 0; let t = run(R, T0, 1); const c = R.s.chest; assert.ok(c);
  const had = R.s.res.ore; assert.equal(R.act('p0', { a: 'chest', id: c.id + 1 }, t).ok, false); assert.ok(R.act('p1', { a: 'chest', id: c.id }, t).ok); assert.ok(R.s.res.ore.gt(had)); assert.equal(R.act('p0', { a: 'chest', id: c.id }, t).ok, false);
  R.s.nextChest = 0; t = run(R, t, 1); assert.ok(R.s.chest); { const id = R.s.chest.id, h = R.s.res.ore; R.fx = []; t = run(R, t, 91); const f = R.fx.find((x) => x.k === 'chestOpen'); assert.equal(f?.who, null); assert.notEqual(R.s.chest?.id, id); assert.ok(R.s.res.ore.gt(h)); } // 放っておくと、助手が開けてくれる
  const n = [0, 0, 0, 0]; let dry = 0, worst = 0; R.fx = []; for (let i = 0; i < 4000; i++) { R.openChest(R.s.players.p0, t); const k = R.fx.filter((f) => f.k === 'chestOpen').at(-1).tier; R.fx = []; n[k]++; dry = k >= 2 ? 0 : dry + 1; worst = Math.max(worst, dry); }
  assert.ok(worst <= 6, `外れ${worst}連続`); assert.ok(n[0] > 1900 && n[1] > 750 && n[3] > 40 && n[3] < 130, n.join());
});
test('前の版の記録も読める', () => { const o = JSON.parse(room().save()); for (const k of ['fever', 'chest', 'nextChest', 'luck']) delete o[k]; const R = Room.load(JSON.stringify(o)); R.setOnline('p0', true, T0); R.tick(T0 + 1000); assert.ok(R.act('p0', { a: 'tap', n: 3 }, T0 + 1000).ok); assert.ok(R.s.fever > 0); });
