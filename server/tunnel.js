// 家の外からもつながるURLを用意する。Cloudflareの無料の仕組み(Quick Tunnel)を使い、登録も、ルーターの設定も要らない
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin');
const FROM = 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const works = (cmd) => new Promise((ok) => { const p = spawn(cmd, ['--version'], { stdio: 'ignore' }); p.on('error', () => ok(false)); p.on('exit', (c) => ok(c === 0)); });
export async function findTool(log) { // 入っていればそれを使い、無ければ公式の配布元から取ってくる
  const own = path.join(BIN, 'cloudflared.exe');
  for (const c of [process.env.YOAKE_TUNNEL, own, 'cloudflared']) if (c && (await works(c))) return c;
  if (process.platform !== 'win32') throw new Error('cloudflared が見つかりません。入れてから、もう一度起動してください');
  log('  外からつなぐための無料ソフト cloudflared(Cloudflare社)を、公式の配布元から取ってきます。\n  約60MBあるので、少し待ってください(最初の1回だけ)…');
  const r = await fetch(FROM, { signal: AbortSignal.timeout(300000) }); if (!r.ok) throw new Error(`ダウンロードできませんでした(${r.status})`);
  const body = Buffer.from(await r.arrayBuffer()); if (body.length < 5e6 || body.toString('latin1', 0, 2) !== 'MZ') throw new Error('ダウンロードしたファイルが正しくありません');
  fs.mkdirSync(BIN, { recursive: true }); fs.writeFileSync(own + '.part', body); fs.renameSync(own + '.part', own);
  if (!(await works(own))) throw new Error('cloudflared を動かせませんでした。セキュリティソフトが止めているかもしれません');
  return own;
}
// onUrl(url): つながった時。切れてURLが変わった時も呼ぶ。onDown(): 切れた時。返り値のstop()で終わる
export function openTunnel({ cmd, port, onUrl, onDown, onError, retry = 5000 }) {
  let child = null, ended = false, n = 0;
  const run = () => {
    let url = null, up = false, text = '', told = false;
    child = spawn(cmd, ['tunnel', '--no-autoupdate', '--url', `http://localhost:${port}`], { stdio: ['ignore', 'pipe', 'pipe'] });
    const slow = setTimeout(() => { if (!up && !told) { told = true; onError?.('60秒たっても、つながりません。インターネットの接続を確かめてください(このまま続けて試します)'); } }, 60000);
    const read = (d) => {
      text = (text + d).slice(-8000); url ??= text.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/)?.[0] ?? null;
      if (url && !up && /Registered tunnel connection/.test(text)) { up = true; n = 0; onUrl(url); }
    };
    child.stdout.on('data', read); child.stderr.on('data', read);
    let gone = false; const over = async () => {
      if (gone) return; gone = true; clearTimeout(slow); if (ended) return; if (up) onDown?.();
      else if (n === 0) onError?.(/429|too many/i.test(text) ? '今は混み合っています。少し待ってから、もう一度つなぎます' : '外からつなぐURLを作れませんでした。もう一度試します');
      await wait(Math.min(60000, retry * 2 ** n++)); if (!ended) run();
    };
    child.on('error', over); child.on('exit', over);
  };
  run();
  const stop = () => { ended = true; try { child?.kill(); } catch { /* もう終わっている */ } };
  process.on('exit', stop); return { stop };
}
