// よあけいかだ(釣りのゲーム)の検査
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Raft, ACTS } from '../server/raft.js'; import { startServer } from '../server/server.js'; import { Room } from '../server/engine.js'; import { runRaft } from '../tools/raft-sim.js'; import { join } from '../tools/client.js';
import { CATCH, GOODS, COST, SAIL, SEAS, poolOf, wants } from '../shared/raft.js';
const T0 = 1.7e12, room = (n = 1, seed = 5) => { const R = Raft.create('x', 'x', T0, seed); for (let i = 0; i < n; i++) { R.addPlayer('p' + i, 't' + i, '人' + i, T0); R.setOnline('p' + i, true, T0); } return R; };
const go = (R, t, sec) => { for (let i = 0; i < sec * 5; i++) R.tick((t += 200)); return t; };
test('表: 6つの海に、釣れる物10種と置く物6個ずつ。値段は進むほど高い', () => {
  assert.equal(new Set(CATCH.map((x) => x.name)).size, CATCH.length); SEAS.forEach((_, k) => { assert.deepEqual([0, 1, 2, 3].map((z) => poolOf(k, z).length), [4, 3, 2, 1]); const g = GOODS.filter((x) => x.sea === k); assert.equal(g.length, 6); for (const x of g) assert.ok(COST[x.id] > 0 && Number.isFinite(COST[x.id])); if (k) assert.ok(SAIL[k] > SAIL[k - 1]); });
});
test('影に投げると数秒でかかり、引くと釣れて貝が増える', () => {
  const R = room(); let t = go(R, T0, 2); const h = R.s.shadows[0]; assert.ok(h); assert.equal(R.act('p0', { a: 'cast', x: 0.5, y: 0.5, i: h.i }, t).ok, true); assert.equal(R.act('p0', { a: 'pull' }, t).ok, false); t = go(R, t, 4); const l = R.s.players.p0.line; assert.ok(l.max); for (let i = 0; i < 9 && R.s.players.p0.line; i++) R.act('p0', { a: 'pull' }, (t += 200)); assert.equal(R.s.players.p0.n, 1); assert.ok(R.s.shell > 0); assert.ok(R.s.players.p0.got); assert.equal(R.s.shadows.some((x) => x.i === h.i), false);
});
test('何もしなくても、釣れて、物が増えて、最後まで進む', () => { const r = runRaft(1, 'idle', 3); assert.ok(r.done); assert.ok(r.min > 70 && r.min < 150, String(r.min)); assert.ok(r.quiet < 60, String(r.quiet)); });
test('だべりながら遊ぶと、1人・4人・9人とも45〜85分で朝になる', () => { for (const n of [1, 4, 9]) { const a = [1, 2, 3].map((s) => runRaft(n, 'chat', s).min).sort((x, y) => x - y)[1]; assert.ok(a > 45 && a < 85, `${n}人 ${a}分`); } });
test('ぬしは逃げない。みんなで引くと早く、放っておいても上がる', () => {
  for (const help of [true, false]) { const R = room(3); let t = go(R, T0, 1); R.startBoss(poolOf(0, 3)[0], 54, false); let k = 0; while (R.s.boss && k < 100) { t = go(R, t, 1); k++; if (help) for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) R.act('p' + i, { a: 'pull' }, t); } assert.ok(help ? k < 8 : k <= 56, `${help} ${k}`); assert.equal(R.s.dex[poolOf(0, 3)[0].id].n, 1); }
});
test('仲間の大物を手伝える。小さい物は手伝えない', () => {
  const R = room(2), t = go(R, T0, 1), p = R.s.players.p1; R.s.players.p0.line = null; p.line = { x: 0.5, y: 0.5, at: t, i: null, z: 2, bite: 0, hp: 7, max: 7, help: {} }; assert.equal(R.act('p0', { a: 'pull' }, t).ok, true); assert.equal(p.line.help.p0, 1); assert.equal(p.line.hp, 6); p.line.z = 0; assert.equal(R.act('p0', { a: 'pull' }, t).ok, false);
});
test('引けるのは毎秒12回まで', () => { const R = room(); const t = go(R, T0, 2); R.startBoss(poolOf(0, 3)[0], 1000, false); let ok = 0; for (let i = 0; i < 100; i++) ok += R.act('p0', { a: 'pull' }, t + i * 10).ok ? 1 : 0; assert.ok(ok <= 24, String(ok)); });
test('買い物: 足りない・順番が先・もう買った物は断る。6つそろうと出航できる', () => {
  const R = room(), t = go(R, T0, 1); assert.equal(R.act('p0', { a: 'buy', id: 'rod1' }, t).err, 'short'); R.s.shell = 1e9; assert.equal(R.act('p0', { a: 'buy', id: 'rope' }, t).ok, false); assert.equal(R.act('p0', { a: 'sail' }, t).ok, false);
  while (wants(R.s).length) assert.equal(R.act('p0', { a: 'buy', id: wants(R.s)[0].id }, t).ok, true); assert.equal(R.act('p0', { a: 'buy', id: 'rod1' }, t).ok, false); assert.equal(R.act('p0', { a: 'sail' }, t).ok, true); assert.equal(R.s.sea, 1);
});
test('太陽を釣ると朝になり、次の夜へ。図鑑と帽子は残る', () => {
  const R = room(2); let t = go(R, T0, 1); R.s.sea = 5; for (const g of GOODS) R.s.own[g.id] = 1; R.s.shell = 1e13; R.s.players.p0.hats.push('duck'); assert.equal(R.act('p0', { a: 'sail' }, t).ok, true); assert.ok(R.s.boss.sun); t = go(R, t, 85); assert.ok(R.s.dawn); assert.equal(R.act('p0', { a: 'next' }, t).ok, true); assert.equal(R.s.night, 2); assert.equal(R.s.sea, 0); assert.deepEqual(R.s.own, {}); assert.ok(R.s.dex[CATCH.at(-1).id]); assert.deepEqual(R.s.players.p0.hats, ['duck']); assert.ok(R.st.val > 1);
});
test('不正な命令は断り、状態を変えない', () => {
  const R = room(2), t = go(R, T0, 1), bad = [{ a: 'cast', x: -1, y: 0 }, { a: 'cast', x: NaN, y: 0 }, { a: 'cast', x: '0', y: 0 }, { a: 'cast', x: 0.5, y: 0.5, i: 99999 }, { a: 'buy', id: '__proto__' }, { a: 'buy', id: {} }, { a: 'say', text: 5 }, { a: 'say', text: '   ' }, { a: 'stamp', i: 99 }, { a: 'stamp', i: 'length' }, { a: 'hat', k: 'duck' }, { a: 'poke', id: '__proto__' }, { a: 'poke', id: 'p0' }, { a: 'talk', v: 'c' }, { a: 'eat', v: 'good' }, { a: 'box' }, { a: 'next' }, { a: 'rename', name: '' }, { a: 'constructor' }, { a: null }];
  const was = JSON.stringify([R.s.shell, R.s.own, R.s.chat, R.s.players.p0.line]); for (const m of bad) assert.equal(R.act('p0', m, t).ok, false, JSON.stringify(m)); assert.equal(JSON.stringify([R.s.shell, R.s.own, R.s.chat, R.s.players.p0.line]), was); assert.ok(Object.keys(ACTS).length > 10);
});
test('何がかかったか・引き継ぎコード・乱数は画面に送らない', () => { const R = room(1); let t = go(R, T0, 1); R.startBoss(poolOf(0, 3)[0], 50, false); const v = JSON.stringify(R.view()); assert.equal(v.includes('"t0"'), false); assert.equal(v.includes(poolOf(0, 3)[0].id + '"'), false); assert.equal('seed' in R.view(), false); void t; });
test('保存して読み直しても続きから。留守の間は少しずつ増える', () => { const R = room(1); let t = go(R, T0, 60); R.s.shell = 500; R.buy(null, 'cat'); const n = R.s.shell, Q = Raft.load(JSON.parse(R.save())); assert.equal(Q.s.shell, n); assert.equal(Q.s.own.cat, 1); Q.setOnline('p0', true, t + 3600e3); Q.tick(t + 3600e3); assert.ok(Q.s.shell > n); assert.ok(Q.s.shell < n + 5000); });
test('サーバー: いかだの部屋に9人。全員の画面が同じになり、保存から戻る。前のゲームの部屋も残る', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'raft-')); let srv = await startServer({ port: 26000 + Math.floor(Math.random() * 3000), dataDir: dir, quiet: true }); const cs = [await join(srv.port, { t: 'create', name: 'い', code: 'いかだ', game: 'raft' })]; for (let i = 2; i < 10; i++) cs.push(await join(srv.port, { t: 'join', name: 'ろ' + i, code: 'いかだ' })); const old = await join(srv.port, { t: 'create', name: 'む', code: 'まえの' }); assert.equal(old.s.kind, undefined);
  assert.equal((await join(srv.port, { t: 'join', name: '十', code: 'いかだ' })).reply.code, 'full'); cs[0].act('say', { text: 'こんばんは' }); for (const c of cs) c.act('cast', { x: 0.5, y: 0.5, i: null }); await cs[0].settle(3); assert.equal(cs[0].s.kind, 'raft'); assert.equal(cs[8].s.chat[0].text, 'こんばんは'); const by = new Map(); for (const c of cs) c.onState = (x) => { const k = JSON.stringify(x.s); if (by.has(x.q)) assert.equal(by.get(x.q), k); else by.set(x.q, k); }; await cs[0].settle(6); assert.equal(cs.reduce((a, c) => a + c.gaps + c.errs.length, 0), 0);
  const token = cs[0].token; await srv.close(); srv = await startServer({ port: 26000 + Math.floor(Math.random() * 3000), dataDir: dir, quiet: true }); assert.equal([...srv.rooms.values()].filter((h) => h.R instanceof Raft).length, 1); assert.equal([...srv.rooms.values()].filter((h) => h.R instanceof Room).length, 1); const b = await join(srv.port, { t: 'resume', token }); assert.equal(b.s.chat[0].text, 'こんばんは'); await srv.close();
});
