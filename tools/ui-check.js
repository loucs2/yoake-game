// 画面の自動検査。本物のブラウザで、幅360・768・1920pxを操作して撮影する(開発用。遊ぶだけなら不要)
//   node tools/ui-check.js [撮影の保存先フォルダ] [--pad]   --pad はコントローラーの検査だけ
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
import { startServer } from '../server/server.js';
import { simulate } from './sim.js';
import { B } from '../shared/big.js';
import { ACHS } from '../shared/data.js';
import { pressure } from '../shared/puzzle.js';
import { FISH, FISHES } from '../shared/fish.js';
import { GOODS, SAIL, statsOf } from '../shared/raft.js';
const SAW = 'fish talk chest fever skill sky meteor sync fuse mole code valve trade ignite card exp power gears drones heat recast beast lord keep night'.split(' ');
const knows = (R) => { for (const p of Object.values(R.s.players)) { p.saw = Object.fromEntries(SAW.map((k) => [k, 1])); p.fish = { n: 1, at: Date.now() + 1e9, id: null, help: {} }; } R.s.guide = null; R.dirty = true; };
const launch = (R, id, k) => { Object.assign(R.s, { vote: null, voteQ: [], invite: null, playAt: 0 }); return R.act(id, { a: 'play', k }, Date.now()); }; // 全員イベントを始める
// 説明をもう読んだことにし、釣りは止めておく(説明そのものは --new で検査)

const need = createRequire(import.meta.url), glob = createRequire('/');
let pw; for (const r of [need, glob]) { try { pw = r('playwright'); break; } catch { /* 次を試す */ } }
if (!pw) { console.error('Playwright(ブラウザを自動操作する道具)が見つかりません。開発用の検査なので、遊ぶだけなら不要です。'); process.exit(1); }

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'yoake-ui-'));
const out = process.argv.slice(2).find((x) => !x.startsWith('--')) || tmp(); fs.mkdirSync(out, { recursive: true });
const SIZES = [[360, 740, true], [768, 1024, true], [1920, 1080, false]];
let bad = 0; const errors = [];
const buf = new AsyncLocalStorage(), say = (t) => { const b = buf.getStore(); if (b) b.push(t); else console.log(t); };
// 同時に走らせ、終わった物からまとめて表示する
const together = (list, f) => Promise.all(list.map((x) => buf.run([], async () => { try { await f(...x); } catch (e) { bad++; say('  失敗 途中で止まった: ' + e.message.slice(0, 300)); } console.log(buf.getStore().join('\n')); })));
const ok = (c, t) => { say(`${c ? '  成功' : '  失敗'} ${t}`); if (!c) bad++; };
const browser = await pw.chromium.launch();
const open = async (w, h, touch, name) => {
  const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch }), p = await c.newPage();
  p.on('pageerror', (e) => errors.push(`${name}: ${e.stack}`)); p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|ERR_INTERNET|ERR_CONNECTION/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  return [c, p];
};
// 横にはみ出していないか。押せる物はすべて縦横48px以上か
const layout = (p) => p.evaluate(() => {
  const w = document.documentElement.scrollWidth, small = [], outside = [];
  for (const e of document.querySelectorAll('button, input')) {
    const r = e.getBoundingClientRect(); if (!r.width || getComputedStyle(e).visibility === 'hidden' || getComputedStyle(e).pointerEvents === 'none' || e.classList.contains('met')) continue;
    const n = e.id || e.className || e.textContent.slice(0, 10); if (r.width < 47.5 || r.height < 47.5) small.push(`${n} ${Math.round(r.width)}×${Math.round(r.height)}`); if (r.left < -1 || r.right > innerWidth + 1) outside.push(n);
  }
  const cut = [...document.querySelectorAll('.nav button, .dock button, .goal, .res')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.bottom > innerHeight + 1 || r.top < -1); }).map((e) => e.id || e.className);
  for (const e of document.querySelectorAll('.gb, .gt b, .nav button, .dock b, .dock small, .res .amt, .res .rate')) if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline') cut.push('文字切れ ' + e.textContent);
  if (/\[object|undefined|NaN/.test(document.body.innerText)) cut.push('おかしな文字: ' + document.body.innerText.match(/.{0,10}(\[object|undefined|NaN).{0,10}/)[0]);
  return { over: Math.max(0, w - innerWidth, document.body.scrollWidth - innerWidth), small, outside, cut };
});
const check = async (p, tag, w, shot = true) => {
  if (shot) await p.screenshot({ path: path.join(out, `${tag}-${w}.png`) });
  const r = await layout(p), good = !r.over && !r.small.length && !r.outside.length && !r.cut.length;
  if (!good) { bad++; say(`  失敗 ${w}px ${tag}: はみ出し${r.over}px 小さいボタン[${r.small}] 画面外[${r.outside}] 縦切れ[${r.cut}]`); } else checked++;
};
let checked = 0; const arg = (k) => process.argv.includes(k), some = arg('--pad') || arg('--joy') || arg('--main') || arg('--new') || arg('--raft'), part = (k) => !some || arg(k); // --raft(いかだ) --pad --joy --main --new(前のゲーム) で一部だけ
const press = (p, sel, touch) => (touch ? p.tap(sel) : p.click(sel));

const basic = async (w, h, touch) => {
  say(`\n■ 幅${w}px(${touch ? '指で操作' : 'マウスで操作'})`);
  const srv = await startServer({ port: 0, dataDir: tmp(), quiet: true }), url = 'http://localhost:' + srv.port;
  const [c1, a] = await open(w, h, touch, w + 'A'), [c2, b] = await open(w, h, touch, w + 'B');
  await a.goto(url); await check(a, '01-title', w);
  await a.fill('#name', 'ともり'); await press(a, '#game-kikan', touch); await press(a, '#btn-make', touch); await a.waitForSelector('#game'); ok(true, '部屋を作って参加');
  await press(a, '#btn-invite', touch); const code = await a.textContent('#roomcode'); await a.waitForSelector('.qr svg'); await check(a, '02-invite', w); await press(a, '.modal .mini', touch);
  await b.goto(url); await press(b, '#tab-join', touch); await b.fill('#name', 'ハル'); await b.fill('#code', code); await press(b, '#btn-join', touch); await b.waitForSelector('#game');
  const room = [...srv.rooms.values()][0].R, ps = Object.values(room.s.players); ok(ps.length === 2, `合言葉「${code}」で2人目が参加`);
  const text = (sel) => a.textContent(sel);
  for (let i = 0; i < 14; i++) await press(a, '#btn-tap', touch);
  await a.waitForTimeout(700); const taps = ps[0].run.taps; ok(taps >= 14, `「掘る」を14回押す → サーバーの記録${taps}回、画面の鉱石 ${await text('#res-ore .amt')}`);
  const box = await (await a.$('#cv')).boundingBox(), xy = [box.x + box.width / 2, box.y + box.height / 2]; if (touch) await a.touchscreen.tap(...xy); else await a.mouse.click(...xy);
  await a.waitForTimeout(400); ok(ps[0].run.taps > taps, '太陽を直接押しても掘れる');
  if (await a.isVisible('#nav-eq')) await press(a, '#nav-eq', touch);
  await press(a, '#eq-o1', touch); await a.waitForTimeout(400); ok(room.s.eq.o1 === 1 && (await text('#eq-o1 .cnt')) === '1', '「つるはし台」を1個購入');
  const o0 = room.s.res.ore.num(); await a.waitForTimeout(1500); ok(room.s.res.ore.num() > o0, '自動生産で鉱石が増える'); await check(a, '03-equip', w);
  if (await a.isVisible('#nav-stage')) await press(a, '#nav-stage', touch);
  for (let i = 0; i < 12; i++) await press(a, '#btn-tap', touch);
  await a.waitForTimeout(500); await press(a, '#nav-up', touch); await a.waitForSelector('#p-up .row.can'); await press(a, '#p-up .row.can', touch); await a.waitForTimeout(400); ok(room.s.upg.t1 === 1, '「丈夫な手袋」(最初の強化)を購入'); await check(a, '04-upgrade', w);
  // 長押し
  room.s.res.ore = B(1e6); await a.waitForTimeout(600); if (await a.isVisible('#nav-eq')) await press(a, '#nav-eq', touch);
  const n0 = room.s.eq.o1, r1 = await (await a.$('#eq-o1')).boundingBox(), at = { x: r1.x + r1.width / 2, y: r1.y + r1.height / 2 };
  if (touch) { const cdp = await c1.newCDPSession(a); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }); await a.waitForTimeout(1800); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await a.mouse.move(at.x, at.y); await a.mouse.down(); await a.waitForTimeout(1800); await a.mouse.up(); }
  await a.waitForTimeout(400); const n1 = room.s.eq.o1; ok(n1 - n0 >= 5, `1.8秒の長押しで${n1 - n0}個を連続購入`); await a.waitForTimeout(800); ok(room.s.eq.o1 === n1, '指を離すと止まる');
  if (touch) { for (let i = 0; i < 6; i++) await a.touchscreen.tap(at.x, at.y); const z = await a.evaluate(() => visualViewport.scale); ok(z === 1, `連打しても拡大しない(倍率${z})`); }
  for (const t of ['stage', 'mech', 'crew', 'up', 'eq']) if (await a.isVisible('#nav-' + t)) { await press(a, '#nav-' + t, touch); await a.waitForTimeout(250); await check(a, '05-' + t, w); }
  if (await a.isVisible('#nav-stage')) await press(a, '#nav-stage', touch);
  await press(a, '#btn-menu', touch); await check(a, '06-menu', w); await press(a, '#sw-fx', touch); ok(/切/.test(await text('#sw-fx')), '効果音を消せる'); await press(a, '.modal .mini', touch);
  // 画面どうしの一致
  await a.waitForTimeout(600); ok(room.s.eq.o1 === Number(await a.textContent('#eq-o1 .cnt')) && (await a.textContent('#eq-o1 .cnt')) === (await b.evaluate(() => { document.querySelector('#nav-eq')?.click(); return new Promise((r) => setTimeout(() => r(document.querySelector('#eq-o1 .cnt').textContent), 500)); })), '2人の画面で設備の数が一致');
  // 切断と再接続
  const h0 = [...srv.rooms.values()][0]; for (const k of h0.conns) if (k.pid === ps[0].id) k.terminate(); const was = room.s.made.ore; await a.waitForTimeout(300);
  await a.waitForFunction(() => !document.querySelector('#game').classList.contains('offline'), null, { timeout: 15000 }); await a.waitForTimeout(900); ok(ps[0].online && room.s.made.ore.gt(was), '通信が切れても自動で再接続');
  await a.reload(); await a.waitForSelector('#game'); ok(true, '再読み込みしても続きから'); await c1.close(); await c2.close(); await srv.close();
};

const M = 85, st = simulate({ players: 4, seed: 3, maxMin: M, start: Date.now() - M * 60000 }), s0 = st.room.s; s0.id = 'abcdef12'; s0.inv = 'ABC234'; s0.code = 'ほたる-482';
const names = ['ともり', 'ハル', 'みなと', 'おじいちゃん']; Object.values(s0.players).forEach((p, i) => { Object.assign(p, { name: names[i], token: 'T'.repeat(11) + (i + 2), online: false, away: null, offer: ['quick', 'crit', 'arm'] }); });
const saved = st.room.save();
const late = async (w, h, touch) => {
  say(`\n■ 進んだ部屋の全画面 幅${w}px(4人・85分後)`);
  const dir = tmp(); fs.mkdirSync(path.join(dir, 'rooms'), { recursive: true }); fs.writeFileSync(path.join(dir, 'rooms', 'abcdef12.json'), saved);
  const srv = await startServer({ port: 0, dataDir: dir, quiet: true }), R = [...srv.rooms.values()][0].R, s = R.s, [c, p] = await open(w, h, touch, w + '進');
  Object.assign(s, { event: null, vote: null, voteQ: [], ignite: null, nextEvent: s.time + 9999 }); s.beast.fight = null;
  await p.goto('http://localhost:' + srv.port); await p.click('#tab-tok'); await p.fill('#tok', 'T'.repeat(11) + '2'); await p.click('#btn-tok'); await p.waitForSelector('#game'); knows(R); await p.waitForTimeout(700); await p.evaluate(() => document.querySelector('.modal')?.remove()); await p.waitForTimeout(300);
  const id = Object.keys(s.players)[0], v = async (tag, ms = 700) => { await p.waitForTimeout(ms); await check(p, tag, w); };
  for (const t of ['stage', 'eq', 'up', 'mech', 'crew']) if (await p.isVisible('#nav-' + t)) { await p.click('#nav-' + t); await v('10-' + t, 400); if (t === 'mech') { await p.evaluate(() => { const e = document.querySelector('#p-mech'); e.scrollTop = e.scrollHeight; }); await v('10-mech2', 200); } }
  if (await p.isVisible('#nav-stage')) await p.click('#nav-stage');
  R.offerCards(Date.now()); await v('11-card0'); await p.click('#inv-go'); await v('11-card'); s.vote = null; s.voteQ = [];
  const pick = R.pick.bind(R);
  for (const type of ['meteor', 'fuse', 'sync', 'mole', 'code', 'valve']) {
    launch(R, Object.keys(s.players)[0], type); await p.waitForTimeout(300); const e = s.event, d = e.start - Date.now() - 300;
    e.start -= d; e.end -= d; if (e.beats) e.beats = e.beats.map((x) => x - d); await v('12-' + type, 1900); s.event = null; s.nextEvent = s.time + 9999; await p.waitForTimeout(500);
  }
  for (const k of ['shade', 'rock', 'wind', 'tri']) { s.beast.next = [k, k]; s.beast.readyAt = 0; R.act(id, { a: 'beast', i: 0 }, Date.now()); await v('13-' + k, 1500); s.beast.fight = null; await p.waitForTimeout(500); }
  s.ignite = { end: Date.now() + 12000, hit: {} }; await v('14-ignite'); s.ignite = null; await p.waitForTimeout(300);
  s.sec = 7; s.step = 4; s.un.recast = true; R.filled(Date.now()); await v('15-lord', 1500); ok(s.beast.fight?.id === 'lord', `${w}px: 夜の主が現れる`); R.lordEnd(true, Date.now()); await v('16-keep', 6200); await p.click('.sheet .opt'); await v('17-dawn', 900); ok(s.vote?.kind === 'night', `${w}px: 形見を選ぶと夜明けの画面へ`);
  await p.click('.sheet .opt'); await v('18-night2', 1500); ok(s.night.n === 2 && s.cards.length === 1, `${w}px: 第2夜が始まり、形見が残る`); await c.close(); await srv.close();
};
// 実物の代わりに、ブラウザが返すコントローラーの状態を作って渡す
const fakePad = () => { window.__p = null; navigator.getGamepads = () => [window.__p, null, null, null]; window.__plug = (mapping, id) => { window.__p = { id, index: 0, connected: true, mapping, axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) }; }; window.__btn = (i, v) => { window.__p.buttons[i] = { pressed: v, value: v ? 1 : 0 }; }; };
const PADS = [[360, 740, true, '位置番号'], [390, 780, true, '文字番号'], [1920, 1080, false, '独自番号']];
const padTest = async (w, h, touch, kind) => {
  say(`\n■ コントローラー 幅${w}px(${kind}の機種)`);
  const srv = await startServer({ port: 0, dataDir: tmp(), quiet: true }), [c, p] = await open(w, h, touch, w + 'コントローラー'); await p.addInitScript(fakePad);
  await p.goto('http://localhost:' + srv.port); await p.fill('#name', 'ともり'); await press(p, '#game-kikan', touch); await press(p, '#btn-make', touch); await p.waitForSelector('#game');
  const R = [...srv.rooms.values()][0].R, s = R.s, me = Object.values(s.players)[0]; knows(R); const K = { 位置番号: { A: 1, B: 0, X: 3, Y: 2 }, 文字番号: { A: 0, B: 1, X: 2, Y: 3 }, 独自番号: { A: 11, B: 10, X: 9, Y: 8 } }[kind]; Object.assign(K, kind === '独自番号' ? { L: 0, R: 1, P: 2, M: 3 } : { L: 4, R: 5, ZR: 7, P: 9, M: 8, up: 12, down: 13, left: 14, right: 15 });
  const btn = async (k, ms = 70, after = 130) => { await p.evaluate((i) => window.__btn(i, true), K[k]); await p.waitForTimeout(ms); await p.evaluate((i) => window.__btn(i, false), K[k]); await p.waitForTimeout(after); };
  const stick = async (x, y, ms = 70) => { await p.evaluate(([a, b]) => { window.__p.axes[0] = a; window.__p.axes[1] = b; }, [x, y]); await p.waitForTimeout(ms); await p.evaluate(() => { window.__p.axes[0] = 0; window.__p.axes[1] = 0; }); await p.waitForTimeout(130); };
  const sel = () => p.evaluate(() => { const e = document.querySelector('.padsel'); return e && (e.id || e.textContent.slice(0, 12)); }), tab = () => p.evaluate(() => document.querySelector('#game').dataset.tab);
  await p.evaluate(([m, id]) => window.__plug(m, id), [kind === '独自番号' ? '' : 'standard', 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)']); await p.waitForSelector('#pad-skip'); await p.waitForTimeout(200); await check(p, '20-pad-ask', w);
  if (kind === '独自番号') { await btn('A'); for (const k of ['B', 'X', 'Y', 'L', 'R', 'P', 'M']) await btn(k); await stick(0, -1); await stick(1, 0); } else await btn('A');
  await p.waitForTimeout(200); ok(!(await p.isVisible('.modal')), 'ボタンの登録が終わる'); const t0 = me.run.taps; for (let i = 0; i < 10; i++) await btn('A', 50, 60); await p.waitForTimeout(400); ok(me.run.taps - t0 === 10, `Aを10回 → ${me.run.taps - t0}回掘る`);
  await btn('A', 1500, 400); ok(me.run.taps - t0 >= 15, `Aの長押しで連続して掘る(+${me.run.taps - t0 - 10}回)`); await check(p, '21-pad-stage', w);
  s.res.ore = B(1e6); s.un.skill = true; s.un.parts = true; await p.waitForTimeout(600);
  if (w < 600) { await btn('R'); ok((await tab()) === 'eq' && (await sel()) === 'eq-o1', 'Rで設備へ。最初の設備が選ばれる'); } else { await stick(0, 1); await p.evaluate(() => 0); let g = 0; while (!/^eq-/.test((await sel()) || '') && g++ < 8) await stick(-1, 0); ok(/^eq-/.test((await sel()) || ''), `スティックで設備へ移動(${await sel()})`); let u = 0; while ((await sel()) !== 'eq-o1' && u++ < 12) await stick(0, -1); }
  const n0 = s.eq.o1 || 0; await btn('A', 70, 500); ok(s.eq.o1 === n0 + 1, 'Aで1個購入'); await btn('A', 1500, 500); ok(s.eq.o1 - n0 >= 5, `Aの長押しで連続購入(${s.eq.o1 - n0 - 1}個)`); const q0 = s.eq.o1; await p.waitForTimeout(500); ok(s.eq.o1 === q0, '離すと止まる'); await check(p, '22-pad-equip', w);
  if (K.down) await btn('down'); else await stick(0, 1); ok((await sel()) !== 'eq-o1' && !!(await sel()), `下へ動くと次を選ぶ(${await sel()})`);
  await stick(0, -1); const po = s.poured.ore, st = s.step; await btn('X', 400, 400); ok(s.poured.ore.gt(po) || s.step > st, 'Xで注ぐ');
  await btn('Y', 70, 400); ok(me.run.skill === 1, 'Yで特技'); await btn('M', 70, 300); ok((await p.isVisible('.rolebtn')) && (await sel()) === 'role-ore', '−で役割の画面'); if (K.down) await btn('down'); else await stick(0, 1); await btn('A', 70, 500); ok(me.role === 'parts' && !(await p.isVisible('.modal')), '役割を選んで変える');
  await btn('P', 70, 300); ok(await p.isVisible('#btn-pad'), '+でメニュー'); await btn('B', 70, 300); ok(!(await p.isVisible('.modal')), 'Bで閉じる');
  if (w < 600) { await btn('B'); ok((await tab()) === 'stage' && !(await sel()), 'Bで装置に戻る'); }
  R.offerCards(Date.now()); await p.waitForTimeout(600); const v = s.vote.id; ok(!(await p.isVisible('.sheet .opt')), '投票は札だけで、画面をふさがない'); if (await sel()) await btn('B'); await stick(0, 1); ok((await sel()) === 'inv-go', 'スティックで札を選ぶ'); await btn('A', 70, 400); if (!(await sel()) || !(await p.evaluate(() => document.querySelector('.padsel')?.matches('.opt')))) { if (K.down) await btn('down'); else await stick(0, 1); } await check(p, '23-pad-vote', w); ok(!Object.keys(s.vote?.votes || {}).length, '投票は、選ぶ前には決まらない'); await btn('A', 70, 500); ok(s.vote?.id !== v && s.cards.length === 1, '投票をAで決める');
  await btn('B'); if (await sel()) await btn('B'); me.fish = { n: 500, at: Date.now(), id: 'f8', big: false, help: {} }; R.dirty = true; await p.waitForSelector('#rod.on'); await check(p, '26-pad-rod', w); await btn('A', 70, 500); ok(s.dex.f8?.n === 1, 'かかったら、Aを押すだけで引き上げる');
  delete me.saw.sky; s.un.event = true; s.nextEvent = 1e9; s.nextSky = 1e-9; await p.waitForSelector('#guide-ok'); await p.waitForTimeout(500); ok((await sel()) === 'guide-ok', '説明が出ると「わかった」が選ばれる'); await btn('A', 70, 600); ok(!!me.saw.sky && !(await p.isVisible('#guide')), 'Aで説明を閉じる'); s.nextSky = 1e9; s.sky = null; s.buffs = [];
  await btn('B'); s.un.event = true; for (const type of ['meteor', 'fuse']) { launch(R, me.id, type); await p.waitForTimeout(300); const e = s.event, d = e.start - Date.now() - 200; e.start -= d; e.end -= d; await p.waitForTimeout(1500); for (let i = 0; i < 14; i++) await btn('A', 50, 170); await p.waitForTimeout(400); const g = type === 'meteor' ? e.got : e.f.ore + e.f.parts + e.f.know; ok(g > 2, `${type === 'meteor' ? '流星群の星をAで取る' : '停電をAで直す'}(${g})`); s.event = null; s.nextEvent = s.time + 9999; await p.waitForTimeout(500); }
  await btn('P', 70, 300); await p.click('#btn-pad'); await p.waitForTimeout(200); await check(p, '24-pad-help', w); ok(/つながっています: Pro Controller/.test(await p.textContent('#pad-status')), 'つながっている機種を表示'); await btn('B', 70, 300);
  const t1 = me.run.taps; await p.evaluate((i) => { window.__btn(i, true); setTimeout(() => { window.__p = null; }, 300); }, K.A); await p.waitForTimeout(1200); const t2 = me.run.taps; await p.waitForTimeout(800); ok(t2 > t1 - 1 && me.run.taps === t2 && !(await p.evaluate(() => document.body.classList.contains('pad'))), '押したまま切れても、操作が残らない');
  await p.evaluate(() => window.__plug('standard', 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)')); await p.waitForTimeout(900); ok(!(await p.isVisible('#pad-skip')), 'つなぎ直しても、登録をやり直さなくてよい'); await c.close(); await srv.close();
};
// Braveの追跡防止で、コントローラーの読み取りが塞がれた時
const braveTest = async (w, how) => {
  say(`\n■ Braveで読み取りが塞がれた時(${how})`);
  const srv = await startServer({ port: 0, dataDir: tmp(), quiet: true }), [c, p] = await open(w, 740, true, 'Brave' + how);
  await p.addInitScript((k) => { Object.defineProperty(navigator, 'brave', { value: { isBrave: async () => true } }); if (k === 'エラー') navigator.getGamepads = () => { throw new DOMException('x', 'SecurityError'); }; if (k === '空') navigator.getGamepads = () => []; if (k === '機能なし') Object.defineProperty(navigator, 'getGamepads', { value: undefined }); }, how);
  await p.goto('http://localhost:' + srv.port); await p.fill('#name', 'ともり'); await p.tap('#game-kikan'); await p.tap('#btn-make'); await p.waitForSelector('#game'); for (let i = 0; i < 5; i++) await p.tap('#btn-tap'); await p.waitForTimeout(600);
  ok(Object.values([...srv.rooms.values()][0].R.s.players)[0].run.taps === 5, '指での操作はふつうに動く'); await p.tap('#btn-menu'); await p.tap('#btn-pad'); await p.waitForTimeout(200); ok(/ライオン/.test(await p.textContent('#pad-status')), 'Shieldsの切り方を案内'); await check(p, '25-brave-' + how, w); await c.close(); await srv.close();
};
// ごほうびの演出: フィーバー・宝箱・連打
const joy = async (w, h, touch) => {
  say(`\n■ ごほうび 幅${w}px`);
  const srv = await startServer({ port: 0, dataDir: tmp(), quiet: true }), [c, p] = await open(w, h, touch, w + '褒'); await p.goto('http://localhost:' + srv.port); await p.fill('#name', 'ともり'); await press(p, '#game-kikan', touch); await press(p, '#btn-make', touch); await p.waitForSelector('#game');
  const R = [...srv.rooms.values()][0].R, s = R.s, me = Object.values(s.players)[0]; knows(R); Object.assign(s.un, { parts: true, know: true }); for (const [k, n] of [['o1', 30], ['o2', 12], ['o3', 4], ['p1', 25], ['p2', 8], ['k1', 9], ['k2', 3]]) s.eq[k] = n; s.nextChest = 1e9; s.fever = 0.9; R.dirty = true;
  const b = await p.locator('#btn-tap').boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForFunction(() => document.body.classList.contains('fever'), null, { timeout: 25000 }); ok(s.buffs.some((x) => x.id === 'fever'), '長押しを続けるとフィーバーになる'); await p.waitForTimeout(450); await check(p, '30-fever', w); await p.waitForTimeout(1900); await check(p, '31-fever', w); await p.mouse.up(); ok(me.run.taps > 25, `連打が数えられる(${me.run.taps})`);
  s.buffs = s.buffs.filter((x) => x.id !== 'fever'); s.fever = 0; await p.waitForTimeout(500); ok(!(await p.evaluate(() => document.body.classList.contains('fever'))), '時間が来るとフィーバーが終わる');
  for (const [tier, tab] of [[0, 'eq'], [1, 'up'], [2, 'stage'], [3, 'stage']]) { if (w < 600) await press(p, '#nav-' + tab, touch); s.nextChest = 0; await p.waitForSelector('#chest.on'); s.nextChest = 1e9; if (tier < 3) await check(p, '32-chest-' + tab, w); const rnd = R.rnd.bind(R); R.rnd = () => { R.rnd = rnd; return [0.9, 0.3, 0.05, 0.01][tier]; }; const had = s.res.ore; await press(p, '#chest', touch); await p.waitForSelector('.cbox.open'); ok(s.res.ore.gt(had) && !s.chest, '宝箱を開けると資源が入る: ' + (await p.textContent('.cbox b'))); await p.waitForTimeout(420); await check(p, '33-open-' + tier, w); await p.waitForSelector('.cbox', { state: 'detached' }); }
  s.res.ore = s.res.ore.add(1e6); s.eq.o1 = 45; R.dirty = true; if (w < 600) await press(p, '#nav-eq', touch); await p.waitForTimeout(300); const r = await p.locator('#eq-o1').boundingBox(); await p.mouse.move(r.x + 150, r.y + 25); await p.mouse.down(); await p.waitForFunction(() => document.querySelector('.bnr'), null, { timeout: 8000 }); await p.waitForTimeout(150); await p.mouse.up(); ok(s.eq.o1 >= 50, `長押しで買い、節目で「生産×2!」が出る(${s.eq.o1}個)`); await check(p, '34-mile', w);
  await press(p, '#btn-menu', touch); await press(p, '#sw-show', touch); await check(p, '35-menu', w); await press(p, '.mbox .mini', touch); s.nextChest = 0; await p.waitForSelector('#chest.on'); s.nextChest = 1e9; await press(p, '#chest', touch); await p.waitForSelector('.cbox.open'); ok(true, '派手な演出を切っても宝箱は開く'); await c.close(); await srv.close();
};
// 外からの招待と、同じ名前で戻ってきた時
const away = async (w, h, touch) => {
  say(`\n■ 招待と席にもどる 幅${w}px`); const srv = await startServer({ port: 0, dataDir: tmp(), quiet: true }), [c, p] = await open(w, h, touch, w + '主'), at = 'http://localhost:' + srv.port; await p.goto(at); await p.fill('#name', 'ともり'); await press(p, '#btn-make', touch); await p.waitForSelector('#game'); srv.setPublic('https://sample-words-for-long-test-address.trycloudflare.com');
  await press(p, '#btn-invite', touch); await p.waitForSelector('.qr svg'); const u = await p.textContent('.url'); ok(/^https:\/\/sample.*\?r=/.test(u), '招待に、外からのURLとQRコードが出る'); await check(p, '40-invite', w); const inv = u.split('?')[1], one = async (n) => { const [cc, q] = await open(w, h, touch, w + n); await q.goto(at + '/?' + inv); await q.fill('#name', 'ハル'); await press(q, '#btn-join', touch); return [cc, q]; };
  const [c1, q1] = await one('友1'); await q1.waitForSelector('#game'); await c1.close(); await p.waitForTimeout(300); const R = [...srv.rooms.values()][0].R, id = Object.values(R.s.players).find((x) => x.name === 'ハル').id; const [c2, q2] = await one('友2'); await q2.waitForSelector('#btn-same'); await check(q2, '41-same', w); await press(q2, '#btn-same', touch); await q2.waitForSelector('#game'); ok(R.s.players[id].online && Object.keys(R.s.players).length === 2, 'ブラウザに記録が無くても、同じ名前で自分の席にもどれる'); ok(!(await q2.isVisible('.modal')), '確認の窓が閉じる');
  await c2.close(); await p.waitForTimeout(300); const [c3, q3] = await one('友3'); await q3.waitForSelector('#btn-other'); await press(q3, '#btn-other', touch); await q3.waitForSelector('#game'); ok(Object.keys(R.s.players).length === 3, '別の人なら新しい席になる'); await c3.close(); await c.close(); await srv.close();
};
// 新しい遊び: 長さの選択・太陽の急所・星つり・だべり台・初めての説明・誘い・連打ではないイベント・空もよう・図鑑・実績
const fresh = async (w, h, touch) => {
  say(`\n■ 星つりとだべり台 幅${w}px`); const srv = await startServer({ port: 0, dataDir: tmp(), quiet: true }), at = 'http://localhost:' + srv.port, [c, p] = await open(w, h, touch, w + '新'); await p.goto(at + '/?debug'); await p.fill('#name', 'ともり'); await press(p, '#game-kikan', touch); await press(p, '#len-long', touch); await press(p, '#len-short', touch); await press(p, '#btn-make', touch); await p.waitForSelector('#game');
  const R = [...srv.rooms.values()][0].R, s = R.s, me = Object.values(s.players)[0], v = async (tag, ms = 400) => { await p.waitForTimeout(ms); await check(p, tag, w); }, click = (q) => press(p, q, touch), until = async (f, n = 60) => { for (let k = 0; k < n && !f(); k++) await p.waitForTimeout(50); return f(); };
  ok(s.len === 'short', '「さくっと」の部屋になる'); ok(!(await p.isVisible('#talk')) && !(await p.isVisible('#fever')) && !(await p.isVisible('#btn-dex')), '最初は、だべり台もフィーバーも図鑑も出ていない(1つずつ開く)');
  { let hit = 0; const o0 = s.res.ore, bx = await (await p.$('#cv')).boundingBox(), spot = () => p.evaluate(() => { const o = window.__scene.sp; return o && o.t > 0.15 && [o.x, o.y, o.gold]; }); for (let k = 0; k < 120 && (me.run.spot || 0) < 6; k++) { const o = await spot(); if (o) { if (!hit) await check(p, '49-spot', w); if (o[2]) await check(p, '49-gold', w); hit++; if (touch) await p.touchscreen.tap(bx.x + o[0], bx.y + o[1]); else await p.mouse.click(bx.x + o[0], bx.y + o[1]); await p.waitForTimeout(250); } else await p.waitForTimeout(60); } ok(me.run.spot >= 6 && s.res.ore.sub(o0).num() >= 80, `太陽の急所を${me.run.spot}回ねらって当てる → 鉱石+${Math.round(s.res.ore.sub(o0).num())}(ただのタップなら+${hit})`); }
  Object.assign(s.un, { parts: true, know: true, skill: true }); s.sec = 1; Object.assign(s, { nextChest: 1e9, nextEvent: 1e9, nextSky: 1e9 }); for (const [k, n] of [['o1', 30], ['o2', 12], ['p1', 25], ['k1', 9]]) s.eq[k] = n; R.dirty = true;
  // 星つり
  me.fish = { n: 500, at: Date.now() + 300, id: null, help: {} }; await p.waitForSelector('#guide-ok'); await v('50-guide-fish', 500); await p.waitForTimeout(800); ok(!me.fish.id, '星つりは、説明を読むまで魚がかからない'); await click('#guide-ok'); ok(await until(() => me.fish.id), '読むと、かかる'); me.fish.id = 'f36'; me.fish.big = true; R.dirty = true; await p.waitForSelector('#rod.on'); await v('51-rod', 300); const had = s.res.ore; await click('#rod'); ok(await until(() => s.dex.f36?.n === 1) && s.res.ore.gt(had), '「引き上げる」を押すと釣れて、資源と図鑑が増える'); await v('52-catch', 500); await p.waitForTimeout(3300); ok(!(await p.isVisible('.catch')) && !(await p.isVisible('#rod')), '釣った物の札は、放っておくと消える');
  // だべり台
  const [c2, q] = await open(w, h, touch, w + '友'); await q.goto(at + '/?r=' + s.inv); await q.fill('#name', 'ハル'); await press(q, '#btn-join', touch); await q.waitForSelector('#game'); const you = Object.values(s.players)[1]; s.talk = null; R.guideAt = 0; if (await q.waitForSelector('#guide-ok', { timeout: 6000 }).catch(() => null)) { await v('53-guide-talk', 300); if (await p.isVisible('#guide-ok')) await click('#guide-ok'); await press(q, '#guide-ok', touch); } await p.waitForSelector('#talk.on'); knows(R); s.talk = { n: 60, i: 0, votes: {}, end: Date.now() + 1e7 }; R.dirty = true; await v('54-talk', 500);
  await click('#talk-a'); await press(q, '#talk-b', touch); ok(await until(() => s.talk.votes[me.id] === 0 && s.talk.votes[you.id] === 1), '話題に、それぞれ好きなほうを答える'); await p.fill('#say', '<b>やっほ</b>'); await click('#say-go'); await q.waitForFunction(() => /<b>やっほ<\/b>/.test(document.querySelector('#tlog').textContent)); ok(!(await q.$('#tlog li b b')), '送った文字が仲間に届き、命令としては働かない'); await q.fill('#say', 'おつかれ'); await q.keyboard.press('Enter'); await p.waitForFunction(() => /ハルおつかれ/.test(document.querySelector('#tlog').textContent)); await click('#talk-quick'); await v('55-quick', 250); await p.locator('.tst button').first().click(); ok(await until(() => s.chat.at(-1)?.text === 'それな'), '定型のひとことを送る'); const b0 = s.talk.n; await click('#talk-next'); ok(await until(() => s.talk.n === b0 + 1), '別の話題にかえる');
  await click('#talk-close'); await v('56-closed', 300); ok(!(await p.isVisible('#talk')), 'だべり台をしまう'); await q.fill('#say', 'いる?'); await press(q, '#say-go', touch); await p.waitForFunction(() => document.querySelector('#talk-open .badge').textContent === '1'); await click('#talk-open'); ok(await p.isVisible('#talk'), 'しまっている間に届いた数が出て、もう一度開ける');
  you.fish = { n: 600, at: Date.now(), id: 'f41', big: true, help: {} }; R.dirty = true; await p.waitForSelector('#rod.mate'); await v('57-mate', 250); await click('#rod'); ok(await until(() => you.fish.help?.[me.id]), '仲間の大物を手伝う'); await q.waitForSelector('#rod.on'); await press(q, '#rod', touch); ok(await until(() => s.dex.f41), '仲間が釣り上げる'); await v('58-matecatch', 400); knows(R);
  // 誘いとイベント
  s.un.event = true; for (const type of ['mole', 'code', 'valve']) {
    delete me.saw[type]; delete you.saw[type]; s.playAt = 0; s.invite = { type, end: Date.now() + 100000 }; R.dirty = true; await p.waitForSelector('#inv.on'); await v('60-invite-' + type, 200); ok(!s.event, '誘いは札で出るだけで、勝手には始まらない'); await click('#inv-go'); await p.waitForSelector('#guide-ok'); await v('61-guide-' + type, 500); await p.waitForTimeout(500); ok(!s.event, `「${type}」は説明を読むまで始まらない`); await click('#guide-ok'); await p.waitForTimeout(500); ok(!s.event && (await p.isVisible('.gwait')), '1人だけ読み終えた時は、仲間を待つ'); await press(q, '#guide-ok', touch); await until(() => s.event); const e = s.event; ok(!!e && e.start > Date.now() + 2000, '2人が読むと始まる'); const d = e.start - Date.now() - 400; e.start -= d; e.end -= d; await p.waitForTimeout(900); await check(p, '62-' + type, w);
    if (type === 'mole') { while (s.event === e) { const t = Date.now() - e.start, j = e.m.findIndex((x, k) => !x[2] && !(k in e.hit) && t > x[0] + 150 && t < x[0] + 1200); if (j >= 0) await p.evaluate((i) => document.querySelector(`.hole[data-i="${i}"]`).click(), e.m[j][1]); await p.waitForTimeout(70); if (t > 21000) break; } ok(e.got >= e.goal, `影ねずみを画面で追い払う(${e.got}/${e.goal})`); }
    if (type === 'code') { for (let i = 0; i < 3; i++) { while (Date.now() - e.start < e.r[i].go + 150) await p.waitForTimeout(60); if (i === 0) await check(p, '63-code', w); for (const k of e.r[i].k) { await p.evaluate((x) => document.querySelector('.cl.c' + x).click(), k); await p.waitForTimeout(130); } } await p.waitForTimeout(300); ok(e.pos[me.id].join() === '3,4,5' && !!s.ach.perfect1, '灯りの暗号を全問正解 → 実績がつく'); s.event = null; }
    if (type === 'valve') { for (let i = 0; i < 3; i++) { while (s.event === e && (e.i !== i || e.pop !== null || pressure(Date.now() - e.start - e.rs) < 20)) await p.waitForTimeout(40); if (s.event !== e) break; e.secret = Math.max(e.secret, 50); for (const x of [p, q]) await x.evaluate(() => document.querySelector('#valve-stop').click()); await p.waitForTimeout(500); if (!i) await check(p, '64-valve', w); } ok(e.sum[me.id]?.length >= 2 && e.sum[me.id].every((x) => x > 0.2), `圧力弁を破裂の前に止める(${e.sum[me.id]?.map((x) => Math.round(x * 60))})`); s.event = null; }
    await p.waitForTimeout(500);
  }
  await c2.close(); await p.waitForTimeout(300); s.vote = null; R.offerCards(Date.now()); await v('65-vote', 500); ok(!(await p.isVisible('.sheet .opt')), '導きの投票は、札を押すまで画面をふさがない'); delete me.saw.card; await click('#inv-go'); await v('66-cards', 300); await p.click('.sheet .opt'); ok(await until(() => s.cards.length === 1), '札を開いて導きを選ぶ');
  for (const k of ['orerain', 'gearwind', 'starnear', 'thunder', 'market', 'hotnight']) { R.setSky(k, Date.now()); await v('67-' + k, 1900); } s.sky = null; s.buffs = []; await click('#btn-menu'); await v('68-menu', 200); await click('#btn-howto'); await p.click('.gd:nth-child(2) summary'); await v('69-howto', 200); await click('.modal .mini'); for (const x of FISH.slice(0, 30)) s.dex[x.id] ??= { n: 1, cm: x.cm, who: 'ハル' }; R.dirty = true; await p.waitForFunction((n) => document.querySelector('#btn-dex small').textContent.startsWith(n + '/'), Object.keys(s.dex).length); await click('#btn-dex'); await v('70-dex', 200); ok((await p.locator('.dx').count()) === FISH.length && (await p.locator('.dx:not(.no)').count()) === Object.keys(s.dex).length && !(await p.textContent('.dexg')).includes(FISHES.f42.name), '図鑑: 釣った物だけ名前が見える'); await click('.modal .mini');
  if (await p.isVisible('#nav-crew')) await click('#nav-crew'); await click('#btn-games'); await v('71-games', 200); s.playAt = 0; await click('#play-meteor'); ok(await until(() => s.event?.type === 'meteor'), '「みんなで遊ぶ」から、好きな時に始める'); s.event = null; await p.waitForTimeout(300); if (await p.isVisible('#nav-crew')) await click('#nav-crew'); await click('#btn-book'); await v('72-book', 200); ok((await p.locator('.ach').count()) === ACHS.length && (await p.locator('.ach.ok').count()) === Object.keys(s.ach).length, `実績帳に${ACHS.length}個が並ぶ(達成${Object.keys(s.ach).length})`); await c.close(); await srv.close();
};
const raftUI = async (w, h, touch) => { // よあけいかだ: 画面の操作だけで遊ぶ
  say(`\n■ よあけいかだ 幅${w}px`); const srv = await startServer({ port: 0, dataDir: tmp(), quiet: true }), at = 'http://localhost:' + srv.port, [c, p] = await open(w, h, touch, w + '筏'), click = (q) => press(p, q, touch), v = (k, ms = 0) => p.waitForTimeout(ms).then(() => check(p, k, w));
  const until = async (f, ms = 9000) => { for (const e = Date.now() + ms; Date.now() < e;) { if (await f()) return true; await p.waitForTimeout(60); } return false; };
  await p.goto(at); await p.fill('#name', 'ともり'); await check(p, '80-title', w); await click('#btn-make'); await p.waitForSelector('#sea'); const R = [...srv.rooms.values()][0].R, s = R.s, me = Object.values(s.players)[0]; ok(s.kind === 'raft', '最初から「いかだ」が選ばれている'); s.nextEv = 1e9; ok(await p.isVisible('#tip-ok'), '最初に、投げ方の説明が出る'); await v('81-start', 600);
  const at2 = await p.evaluate(() => { const b = document.querySelector('.rdock').getBoundingClientRect(), t = document.querySelector('.rtip').getBoundingClientRect(); return [innerWidth, b.top, t.top]; }); me.line = null; me.castAt = Date.now() + 1e9; s.shadows = [{ i: 900, z: 1, x: 0.5, y: 0.12, v: 0.0001, at: Date.now(), by: null }]; R.spawnAt = Date.now() + 1e9; await p.waitForTimeout(700); void at2;
  const pos = await p.evaluate(() => { const W = innerWidth, H = innerHeight, d = document.querySelector('.rdock').getBoundingClientRect(), t = document.querySelector('.rtop').getBoundingClientRect().bottom, wide = W >= 900, tip = document.querySelector('.rtip'), yb = wide ? H - 96 : d.top + (tip.classList.contains('on') ? tip.offsetHeight : 0), y = Math.round(t + (yb - t) * (wide ? 0.62 : 0.56)), xl = wide ? 30 : 8, xr = wide ? W - 326 : W - 8; return [xl + 0.5 * (xr - xl), y + 34 + 0.12 * (yb - y - 60)]; });
  if (touch) await p.touchscreen.tap(...pos); else await p.mouse.click(...pos); ok(await until(() => me.line?.i === 900), '影を押すと、そこへ糸が飛ぶ'); ok(await until(() => me.line?.max > 0), '数秒でかかる'); await v('82-bite', 200); for (let i = 0; i < 6 && me.line; i++) { if (touch) await p.touchscreen.tap(...pos); else await p.mouse.click(...pos); await p.waitForTimeout(130); } ok(await until(() => me.n === 1), '海を押しても引けて、釣れる'); ok(await until(() => p.isVisible('.rgot')), '釣れた物の札が出る'); await v('83-catch', 250);
  R.spawnAt = 0; me.castAt = 0; ok(await until(() => s.shadows.some((q) => !q.by)), '次の影が来る'); await p.waitForTimeout(700); await click('#btn-fish'); ok(await until(() => me.line?.i), '「投げる」だけでも影をねらう'); ok(await until(() => me.line?.max), 'かかる'); await until(() => p.evaluate(() => document.querySelector('#btn-fish').dataset.m === 'pull')); for (let i = 0; i < 9 && me.n < 2; i++) { await click('#btn-fish'); await p.waitForTimeout(120); } ok(await until(() => me.n >= 2), 'ボタンだけで釣れる');
  s.shell = 60; ok(await until(() => p.isVisible('#buy-rod1.can')), '買える札が光る'); await v('84-can', 100); await click('#buy-rod1'); ok(await until(() => s.own.rod1), '札を押すと買える'); await click('#buy-pot'); ok(await until(() => p.isVisible('.toast')), '足りない時は、あといくつかを知らせる');
  const [c2, q] = await open(w, h, touch, w + '友筏'); await q.goto(at + '/?r=' + s.inv); await q.fill('#name', 'ハル'); await press(q, '#btn-join', touch); await q.waitForSelector('#sea'); const yu = Object.values(s.players).find((x) => x.name === 'ハル'); await p.waitForTimeout(500); if (w < 900) { await click('#btn-talk'); } ok(await p.isVisible('#rsay'), '2人になると、会話の欄が使える'); await p.fill('#rsay', '<b>こんばんは</b>'); await click('#rsay-go'); ok(await until(async () => (await q.textContent('.rlog')).includes('<b>こんばんは</b>')), '文字が友達に届く(記号もそのまま)'); await click('.rst button:nth-child(4)'); s.talk = { q: '無人島に1つだけなら?', a: 'ナイフ', b: 'ふとん', n: 99, end: s.time + 99, ans: {}, paid: false }; await p.waitForTimeout(500); await click('#rq-b'); ok(await until(() => s.talk.ans[me.id] === 'b'), '話題に答える'); await v('85-talk', 200); if (w < 900) await click('#rtalk-x');
  me.line = null; me.castAt = Date.now() + 1e9; yu.act = Date.now(); s.box = null; yu.line = { x: 0.5, y: 0.4, at: Date.now(), i: null, z: 2, bite: 1, hp: 7, max: 7, help: {} }; ok(await until(() => p.evaluate(() => document.querySelector('#btn-fish').dataset.m === 'help')), '仲間の大物で「手伝う」に変わる'); await v('86-help', 100); await click('#btn-fish'); ok(await until(() => yu.line === null || yu.line.help[me.id]), '手伝える'); yu.line = null; yu.castAt = Date.now() + 1e9;
  s.box = { x: 0.5, y: 0.3, end: s.time + 40 }; ok(await until(() => p.evaluate(() => document.querySelector('#btn-fish').dataset.m === 'box')), '箱が来るとボタンが変わる'); await v('87-box', 100); await click('#btn-fish'); ok(await until(() => !s.box), '箱を拾う');
  for (const x of ['duck', 'prop', 'mush']) me.hats.push(x); await p.waitForTimeout(700); await click('#btn-dex'); await v('88-dex', 200); await p.waitForTimeout(400); await click('[data-hat=duck]'); ok(await until(() => me.hat === 'duck'), '帽子をかぶる'); await click('.modal .mini'); await click('#btn-menu'); await click('#btn-howto'); await v('89-howto', 150); await click('.modal .mini');
  for (const id of ['cat', 'pot', 'lantern', 'cushion', 'radio']) s.own[id] = 1; R.st = statsOf(s.own); s.pot = ['やかん', 'だれかの片方の靴下']; R.cook(); await p.evaluate(() => { for (const b of document.querySelectorAll('#tip-ok')) b.click(); }); await p.waitForTimeout(1200); if (await p.isVisible('#tip-ok')) { await click('#tip-ok'); await p.waitForTimeout(500); } ok(await until(async () => { if (await p.isVisible('#tip-ok')) await click('#tip-ok'); return p.isVisible('#eat-good'); }), 'なべの料理が出る'); await v('90-dish', 100); await click('#eat-good'); ok(await until(() => s.dish.ate[me.id] === 'good'), '「うまい」と言える');
  s.shell = SAIL[0]; await p.waitForSelector('#btn-sail.can'); await v('91-sail', 100); await click('#btn-sail'); ok(await until(() => s.sea === 1), '帆を上げて次の海へ'); await v('92-sea2', 3200);
  s.sea = 5; for (const g of GOODS) s.own[g.id] = 1; R.st = statsOf(s.own); s.shell = SAIL[5]; await p.waitForTimeout(500); await click('#btn-sail'); ok(await until(() => s.boss?.sun), '最後は太陽を釣る'); await v('93-sun', 1800); s.boss.hp = 6; for (let i = 0; i < 12 && s.boss; i++) { await click('#btn-fish'); await p.waitForTimeout(100); } ok(await until(() => s.dawn), '朝が来る'); await v('94-dawn', 5200); await click('#btn-next'); ok(await until(() => s.night === 2), '次の夜へ'); await v('95-night2', 3000);
  await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); }); R.act(yu.id, { a: 'say', text: 'もどってきて' }, Date.now()); ok(await until(async () => (await p.title()).includes('もどってきて')), '別の作業中は、タブの名前で知らせる'); await p.evaluate(() => { delete document.visibilityState; });
  await p.reload(); await p.waitForSelector('#sea'); ok(Object.values(s.players).length === 2, '開き直しても同じ席にもどる'); await c2.close(); await c.close(); await srv.close();
};
const raftPad = async (w, h, touch) => { // コントローラーだけで、投げる・引く・買う・メニュー
  say(`\n■ よあけいかだ コントローラー 幅${w}px`); const srv = await startServer({ port: 0, dataDir: tmp(), quiet: true }), [c, p] = await open(w, h, touch, w + '筏コントローラー'); await p.addInitScript(fakePad); const btn = async (i, ms = 90) => { await p.evaluate((k) => window.__btn(k, true), i); await p.waitForTimeout(ms); await p.evaluate((k) => window.__btn(k, false), i); await p.waitForTimeout(110); }, until = async (f, ms = 9000) => { for (const e = Date.now() + ms; Date.now() < e;) { if (await f()) return true; await p.waitForTimeout(60); } return false; };
  await p.goto('http://localhost:' + srv.port); await p.fill('#name', 'ともり'); await press(p, '#btn-make', touch); await p.waitForSelector('#sea'); const R = [...srv.rooms.values()][0].R, s = R.s, me = Object.values(s.players)[0]; s.nextEv = 1e9; await p.evaluate(() => window.__plug('standard', 'Pro Controller')); await p.waitForTimeout(900); await btn(1); await p.waitForTimeout(400); ok(!(await p.isVisible('.modal')), 'Aを押すと使えるようになる');
  me.line = null; await until(() => s.shadows.some((q) => !q.by)); await p.waitForTimeout(600); await btn(1); ok(await until(() => me.line), 'Aで投げる'); ok(await until(() => me.line?.max, 40000 / 1), 'かかる'); await p.waitForTimeout(500); await btn(1, 1500); ok(await until(() => me.n >= 1), 'Aの長押しで引ける'); s.shell = 40; await p.waitForTimeout(500); await btn(13); for (let i = 0; i < 6 && !(await p.evaluate(() => document.querySelector('.padsel')?.id === 'buy-rod1')); i++) await btn(await p.evaluate(() => { const a = document.querySelector('.padsel')?.getBoundingClientRect(), b = document.querySelector('#buy-rod1').getBoundingClientRect(); if (!a) return 13; return a.bottom < b.top + 4 ? 13 : a.top > b.bottom - 4 ? 12 : a.left > b.left ? 14 : 15; })); await btn(1); ok(await until(() => s.own.rod1), '十字キーで札を選んで買う'); await check(p, '96-pad', w); await btn(0); await btn(9); ok(await p.isVisible('.modal'), '+でメニュー'); await btn(0); ok(!(await p.isVisible('.modal')), 'Bで閉じる'); await c.close(); await srv.close();
};
if (part('--raft')) { await together(SIZES, raftUI); await together([SIZES[0], SIZES[2]], raftPad); }
if (part('--new')) await together(SIZES, fresh);
if (part('--joy')) { await together(SIZES, joy); await together(SIZES, away); }
if (part('--pad')) { await together(PADS, padTest); await together([[360, 'エラー'], [360, '空'], [360, '機能なし']], braveTest); }
if (part('--main')) { await together(SIZES, basic); await together(SIZES, late); }
await browser.close();
console.log(`\n画面${checked}枚を検査: 横のはみ出しなし、ボタンはすべて48px以上`); if (errors.length) { bad++; console.log('ブラウザのエラー:', [...new Set(errors)].slice(0, 8)); } else console.log('ブラウザのエラー 0件');
console.log('撮影した画像: ' + out); console.log(bad ? `不合格 ${bad}件` : '画面の検査はすべて成功'); process.exit(bad ? 1 : 0);
