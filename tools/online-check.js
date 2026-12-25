// start-online.bat で開いた公開URLへ、本当に外からつながるかを確かめる。 node tools/online-check.js [ポート]
import WebSocket from 'ws';
import { join } from './client.js';
const port = Number(process.argv[2] || 3000), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const info = async (u) => (await fetch(u + '/api/info', { signal: AbortSignal.timeout(8000) })).json();
let url = null; for (let i = 0; i < 90 && !url; i++) { try { url = (await info(`http://localhost:${port}`)).public; } catch { /* まだ起動中 */ } if (!url) await wait(1000); }
if (!url) { console.log('失敗: 公開URLができませんでした'); process.exit(1); }
let far = null, why = ''; for (let i = 0; i < 40 && !far; i++) { try { far = await info(url); } catch (e) { why = e.cause?.code || e.message; await wait(2000); } }
if (!far) { console.log('失敗: 公開URLを開けません', why); process.exit(1); }
const t0 = Date.now(), page = await (await fetch(url)).text(); console.log(`公開URLで画面を表示: ${page.includes('よあけ機関')} (${Date.now() - t0}ミリ秒)、外からと判定: ${far.outside}、家の中の番地を隠す: ${far.urls.length === 0}`);
const host = await join(port, { t: 'create', name: '主' }), w = new WebSocket(url.replace('https', 'wss') + '/ws', { origin: url }); await new Promise((ok, ng) => { w.on('open', ok); w.on('error', ng); });
const got = []; w.on('message', (d) => got.push(JSON.parse(d))); w.send(JSON.stringify({ t: 'join', name: '遠くの友', code: host.s.inv })); for (let i = 0; i < 100 && !got.some((m) => m.t === 'full'); i++) await wait(100);
const c = Date.now(); w.send(JSON.stringify({ t: 'ping', c })); while (!got.some((m) => m.t === 'pong') && Date.now() - c < 8000) await wait(5); const rtt = Date.now() - c;
for (let i = 0; i < 20; i++) { w.send(JSON.stringify({ t: 'a', a: 'tap', n: 1 })); await wait(120); } await wait(800);
const taps = Object.values(host.s.players).find((p) => p.name === '遠くの友')?.run.taps, ok = page.includes('よあけ機関') && far.outside && !far.urls.length && taps === 20;
console.log(`外から参加してタップ20回 → 家の側に${taps}回とどいた。往復${rtt}ミリ秒`); console.log(ok ? '合格' : '失敗'); process.exit(ok ? 0 : 1);
