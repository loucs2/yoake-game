import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import { startServer, normCode } from '../server/server.js';
import { join, Client } from '../tools/client.js';
import WebSocket from 'ws';
import { B } from '../shared/big.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'yoake-'));
const live = [];
const boot = async (dataDir = tmp(), o = {}) => { const S = await startServer({ port: 0, dataDir, host: '127.0.0.1', quiet: true, ...o }); live.push(S); return S; };
afterEach(async () => { for (const S of live.splice(0)) await S.close(); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const roomOf = (S) => [...S.rooms.values()][0].R;

test('合言葉で9人まで参加でき、10人目は断る', async () => {
  const S = await boot(), cs = [await join(S.port, { t: 'create', name: '一番', code: 'ヨアケ 42' })]; assert.equal(cs[0].reply.t, 'full');
  for (let i = 2; i <= 9; i++) { const c = await join(S.port, { t: 'join', name: '人' + i, code: i % 2 ? 'よあけ42' : 'ﾖｱｹ-４２' }); assert.equal(c.reply.t, 'full', `${i}人目`); cs.push(c); }
  const x = await join(S.port, { t: 'join', name: '十番', code: 'よあけ42' }); assert.equal(x.reply.code, 'full'); assert.match(x.reply.msg, /満員/); assert.equal(Object.keys(cs[0].s.players).length, 9);
  await cs[8].close(); const y = await join(S.port, { t: 'join', name: '十番', code: 'よあけ42' }); assert.equal(y.reply.code, 'full', '切断中の人の席は残る');
  const back = await join(S.port, { t: 'resume', token: cs[8].token }); assert.equal(back.pid, cs[8].pid); back.send({ t: 'leave' }); await sleep(100);
  const z = await join(S.port, { t: 'join', name: '十番', code: 'よあけ42' }); assert.equal(z.reply.t, 'full', '退室した席には入れる');
  const dup = await join(S.port, { t: 'create', name: 'a', code: 'よあけ42' }); assert.equal(dup.reply.code, 'taken'); const none = await join(S.port, { t: 'join', name: 'a', code: 'ない部屋' }); assert.equal(none.reply.code, 'noroom'); await S.close();
});
test('24時間以上来ていない人の席は空き、本人は席があれば戻れる', async () => {
  let add = 0; const S = await boot(tmp(), { clock: () => Date.now() + add }), cs = [await join(S.port, { t: 'create', name: '主', code: 'せき' })]; for (let i = 0; i < 8; i++) cs.push(await join(S.port, { t: 'join', name: 'n' + i, code: 'せき' }));
  await cs[1].close(); await sleep(50); add = 25 * 3600e3; const n = await join(S.port, { t: 'join', name: '新人', code: 'せき' }); assert.equal(n.reply.t, 'full'); const o = await join(S.port, { t: 'resume', token: cs[1].token }); assert.equal(o.reply.code, 'full'); await S.close();
});
test('切断して再接続すると、同じ人に戻り、離れていた間の生産が入る', async () => {
  let add = 0; const S = await boot(tmp(), { clock: () => Date.now() + add }), a = await join(S.port, { t: 'create', name: 'あ' }); const R = roomOf(S); R.s.eq.o1 = 20; await a.settle(2); const before = R.s.res.ore, rate = R.rt.rate.ore.num();
  a.kill(); await sleep(100); assert.equal(R.members()[0].online, false); add = 120000; const b = await join(S.port, { t: 'resume', token: a.token, auto: true }); assert.equal(b.pid, a.pid); const got = b.s.res.ore.sub(before).num(); assert.ok(got > rate * 119 && got < rate * 123, `${got} / ${rate * 120}`);
  const w = b.reply.fx.find((f) => f.k === 'welcome'); assert.ok(w && w.sec >= 119, 'おかえり表示'); await S.close();
});
test('ほかの人が遊んでいる間に戻っても、部屋の最新の状態になる', async () => {
  const S = await boot(), a = await join(S.port, { t: 'create', name: 'あ', code: 'もどる' }), b = await join(S.port, { t: 'join', name: 'い', code: 'もどる' }); a.kill(); b.act('tap', { n: 10 }); await b.settle(2); const c = await join(S.port, { t: 'resume', token: a.token }); await Promise.all([b.settle(2), c.settle(2)]); await sleep(30); assert.equal(c.q, b.q); assert.equal(String(c.s.res.ore), String(b.s.res.ore)); await S.close();
});
test('サーバーを再起動しても続きから遊べる(正常終了・突然の停止・ファイル破損)', async () => {
  const dir = tmp(); let S = await boot(dir); const a = await join(S.port, { t: 'create', name: 'あ', code: 'ほぞん' }); let R = roomOf(S); R.s.res.ore = B('1.5e400'); R.s.eq.o1 = 7; a.act('buy', { id: 'o1', n: 3 }); await a.settle(2); await S.close();
  S = await boot(dir); let b = await join(S.port, { t: 'resume', token: a.token }); assert.equal(b.s.eq.o1, 10); assert.equal(b.s.res.ore.e, 400); assert.equal(b.s.code, 'ほぞん'); roomOf(S).s.eq.p1 = 3; S.saveAll(); roomOf(S).s.eq.p1 = 99; await S.close({ crash: true }); // 保存せずに落ちた
  S = await boot(dir); b = await join(S.port, { t: 'join', name: 'い', code: 'ほぞん' }); assert.equal(b.s.eq.p1, 3); await S.close();
  const f = path.join(dir, 'rooms', fs.readdirSync(path.join(dir, 'rooms')).find((n) => n.endsWith('.json'))); fs.writeFileSync(f, '{"こわれた'); const warn = console.warn; console.warn = () => {}; S = await boot(dir); console.warn = warn; b = await join(S.port, { t: 'resume', token: a.token }); assert.equal(b.reply.t, 'full', '1世代前から復元'); assert.equal(b.s.eq.o1, 10); await S.close();
});
test('動いている間に自動で保存される', async () => { let add = 0; const dir = tmp(), S = await boot(dir, { clock: () => Date.now() + add }), a = await join(S.port, { t: 'create', name: 'あ' }); a.act('tap', { n: 9 }); await a.settle(1); add = 11000; await sleep(1300); const f = fs.readdirSync(path.join(dir, 'rooms')).find((n) => n.endsWith('.json')); assert.ok(B(JSON.parse(fs.readFileSync(path.join(dir, 'rooms', f), 'utf8')).res.ore).gte(9)); await S.close(); });
test('引き継ぎコードで2台同時につないでも、人数・資源・タップ上限は1人分', async () => {
  const S = await boot(), pc = await join(S.port, { t: 'create', name: 'ふたつ' }), spaced = pc.token.toLowerCase().replace(/(.{4})(?=.)/g, '$1-'), phone = await join(S.port, { t: 'resume', token: spaced }); assert.equal(phone.pid, pc.pid); assert.equal(Object.keys(pc.s.players).length, 1); const R = roomOf(S); assert.equal(R.crew(Date.now()).humans, 1);
  R.s.eq.o1 = 10; await pc.settle(2); const t0 = R.s.last, r0 = R.s.res.ore, rate = R.rt.rate.ore.num(); await sleep(2000); const dt = (R.s.last - t0) / 1000, got = R.s.res.ore.sub(r0).num(); assert.ok(Math.abs(got - rate * dt) < rate * 0.05, `生産が二重にならない ${got} ${rate * dt}`);
  const s0 = R.s.players[pc.pid].run.taps; for (let i = 0; i < 20; i++) { pc.act('tap', { n: 30 }); phone.act('tap', { n: 30 }); await sleep(50); } await pc.settle(1); assert.ok(R.s.players[pc.pid].run.taps - s0 <= 24 + 12 * 1.6, '2台で連打しても上限は1人分');
  R.s.res.ore = B(50); R.s.eq = {}; await pc.settle(1); R.s.res.ore = B(10); pc.act('buy', { id: 'o1', n: 1 }); phone.act('buy', { id: 'o1', n: 1 }); await pc.settle(2); assert.equal(R.s.eq.o1, 1, '同時に買っても1回分しか払えない'); await sleep(450); assert.equal(String(pc.s.res.ore), String(phone.s.res.ore)); await phone.close(); await sleep(50); assert.equal(R.members()[0].online, true, '1台が切れても、もう1台で続く');
  const bad = await join(S.port, { t: 'resume', token: 'XXXXXXXXXXXX' }); assert.equal(bad.reply.code, 'notoken'); await S.close();
});
test('壊れた通信・巨大な通信・秘密の漏れ', async () => {
  const S = await boot(), a = await join(S.port, { t: 'create', name: '<b>a</b>', code: 'ひみつ' }), b = await join(S.port, { t: 'join', name: 'い', code: 'ひみつ' }); for (const m of ['{', '[]', '5', 'null', '{"t":"zzz"}', '{"t":"constructor"}', '{"t":"a","a":"tap","n":1e999}', '{"t":"a"}']) b.send(m); await b.settle(2); assert.ok(!b.closed); assert.ok(b.errs.length >= 6);
  assert.ok(!JSON.stringify(b.s).includes(a.token), '他人の引き継ぎコードは送らない'); const c = new Client(S.port); await c.open(); c.send('x'.repeat(9000)); await sleep(150); assert.ok(c.closed); a.act('tap', { n: 1 }); await a.settle(1); assert.ok(!a.closed);
  const evil = await new Promise((ok) => { const r = http.get({ host: '127.0.0.1', port: S.port, path: '/ws', headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': 13, 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', origin: 'http://evil.example' } }, (x) => ok(x.statusCode)); r.on('upgrade', () => ok(101)); }); assert.equal(evil, 401, 'ほかのサイトからの接続は拒否');
  for (const p of ['/../package.json', '/%2e%2e/package.json', '/data/', '/server/server.js', '/%zz']) { const st = await new Promise((ok) => http.get({ host: '127.0.0.1', port: S.port, path: p }, (x) => ok(x.statusCode))); assert.ok(st >= 400, p); } await S.close();
});
test('合言葉のゆれをそろえる', () => { assert.equal(normCode(' ホタル‐４８２ '), normCode('ほたる-482')); assert.equal(normCode(null), ''); });
test('IPv4とIPv6のどちらの localhost でも、すぐに開ける', async () => {
  const S = await boot(undefined, { host: undefined }), v6 = Object.values(os.networkInterfaces()).flat().some((a) => a.address === '::1');
  for (const host of ['127.0.0.1', ...(v6 ? ['::1'] : [])]) { const st = await new Promise((ok, ng) => http.get({ host, port: S.port, path: '/api/info' }, (x) => ok(x.statusCode)).on('error', ng)); assert.equal(st, 200, host); }
});

test('外からの接続: 部屋は作れず、家の中の番地は見せず、合言葉の総当たりを止める', async () => {
  const S = await boot(), far = (ip) => new Promise((ok, ng) => { const w = new WebSocket(`ws://127.0.0.1:${S.port}/ws`, { headers: { 'cf-connecting-ip': ip } }); w.on('open', () => ok(w)); w.on('error', ng); }), ask = (w, m) => new Promise((ok) => { w.once('message', (d) => ok(JSON.parse(d))); w.send(JSON.stringify(m)); });
  await join(S.port, { t: 'create', name: '主', code: 'そと' }); const w = await far('203.0.113.5'); assert.equal((await ask(w, { t: 'create', name: 'x' })).code, 'outside');
  assert.deepEqual((await (await fetch(`http://127.0.0.1:${S.port}/api/info`, { headers: { 'cf-connecting-ip': '203.0.113.5' } })).json()).urls, []);
  let last; for (let i = 0; i < 16; i++) last = await ask(w, { t: 'join', name: 'x', code: 'ちがう' + i }); assert.equal(last.code, 'slow'); const w2 = await far('203.0.113.6'); assert.equal((await ask(w2, { t: 'join', name: '友', code: 'そと' })).t, 'full'); // ほかの人は巻きこまない
  for (const x of [w, w2]) x.terminate();
});
test('同じ名前の席: 本人なら席に戻り、別人なら新しい席になる', async () => {
  const S = await boot(), a = await join(S.port, { t: 'create', name: '主', code: 'せき2' }), b = await join(S.port, { t: 'join', name: 'ハル', code: 'せき2' }); const twin = await join(S.port, { t: 'join', name: 'ハル', code: 'せき2' }); assert.equal(twin.reply.t, 'full'); assert.notEqual(twin.pid, b.pid); // 遊んでいる最中の人の席は取れない
  await twin.close(); await b.close(); await sleep(60); const q = await join(S.port, { t: 'join', name: 'ハル', code: 'せき2' }); assert.equal(q.reply.code, 'same'); const r = await q.ask({ t: 'join', name: 'ハル', code: 'せき2', same: true }); assert.equal(r.t, 'full'); assert.ok([b.pid, twin.pid].includes(q.pid));
  await q.close(); await sleep(60); const n = await join(S.port, { t: 'join', name: 'ハル', code: 'せき2', same: false }); assert.ok(![a.pid, b.pid, twin.pid].includes(n.pid));
});
