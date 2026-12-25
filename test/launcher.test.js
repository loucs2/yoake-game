import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { join } from '../tools/client.js';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const start = (port, dir) => new Promise((ok, ng) => { const p = spawn(process.execPath, ['server/launcher.js', '--no-open'], { cwd: ROOT, env: { ...process.env, PORT: port, YOAKE_DATA: dir } }); p.text = ''; p.stdout.on('data', (d) => { p.text += d; if (/終わる時|もう動いています/.test(p.text)) ok(p); }); p.on('exit', () => ng(new Error(p.text))); });
test('起動役: URLを表示し、終了の合図で保存し、二重起動は動いている方へ案内する', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yoake-')), port = 20000 + Math.floor(Math.random() * 20000), p = await start(port, dir); assert.match(p.text, new RegExp(`http://localhost:${port}`)); assert.match(p.text, /スマホで遊ぶ/);
  const c = await join(port, { t: 'create', name: 'あ', code: 'きどう' }); c.act('tap', { n: 5 }); await c.settle(1); const q = await start(port, dir); assert.match(q.text, /もう動いています/); q.kill();
  if (process.platform !== 'win32') { p.kill('SIGTERM'); await new Promise((r) => p.once('exit', r)); assert.match(p.text, /保存して終了/); } else { p.kill(); await new Promise((r) => p.once('exit', r)); }
  const f = path.join(dir, 'rooms'); assert.equal(fs.readdirSync(f).filter((n) => n.endsWith('.json')).length, 1);
});
// 本物の代わりに、同じ形の知らせを出すだけの物を使う
const FAKE = process.platform === 'win32' ? null : (() => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'yoake-')), 'cloudflared'); fs.writeFileSync(f, `#!${process.execPath}\nconst a = process.argv.slice(2); if (a[0] === '--version') process.exit(0); console.error('INF Requesting new quick Tunnel on trycloudflare.com... https://api.trycloudflare.com/tunnel'); setTimeout(() => console.error('INF |  https://abc-def-' + process.pid + '.trycloudflare.com  |'), 100); setTimeout(() => console.error('INF Registered tunnel connection connIndex=0'), 250); if (process.env.FAKE_DIE) setTimeout(() => process.exit(1), 900); setInterval(() => {}, 1e4);\n`, { mode: 0o755 }); return f; })();
test('外からつなぐ起動: URLを表示して招待に使い、切れたらつなぎ直す', { skip: !FAKE }, async () => {
  const port = 20000 + Math.floor(Math.random() * 20000), info = async () => (await fetch(`http://localhost:${port}/api/info`)).json(), p = spawn(process.execPath, ['server/launcher.js', '--no-open', '--online'], { cwd: ROOT, env: { ...process.env, PORT: port, YOAKE_DATA: fs.mkdtempSync(path.join(os.tmpdir(), 'yoake-')), YOAKE_TUNNEL: FAKE, FAKE_DIE: '1' } }); let t = ''; p.stdout.on('data', (d) => { t += d; });
  const until = async (f) => { for (let i = 0; i < 120 && !(await f()); i++) await new Promise((r) => setTimeout(r, 100)); assert.ok(await f(), t); };
  await until(() => /友達に送るURL/.test(t)); assert.doesNotMatch(t, /URL\s+: https:\/\/api\./); const a = (await info()).public; assert.match(a, /^https:\/\/abc-def-\d+\.trycloudflare\.com$/);
  await until(() => /接続が切れました/.test(t)); await until(() => (t.match(/友達に送るURL/g) || []).length === 2); assert.notEqual((await info()).public, a); p.kill('SIGTERM'); await new Promise((r) => p.once('exit', r)); assert.match(t, /保存して終了/);
});
test('start.bat: 文字化けしない形(ASCII・CRLF)で、案内のページがある', () => { for (const n of ['start.bat', 'start-online.bat']) { const b = fs.readFileSync(path.join(ROOT, n)); assert.ok(b.every((x) => x < 127)); assert.ok(!/[^\r]\n/.test(b.toString())); } assert.ok(fs.existsSync(path.join(ROOT, 'docs', 'nodejs.html'))); });
