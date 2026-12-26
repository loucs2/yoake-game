// 起動役: ポートを決めてサーバーを始め、URLを表示し、ブラウザを開く
import { spawn } from 'node:child_process';
import http from 'node:http';
import { startServer, lanUrls } from './server.js';
import { findTool, openTunnel } from './tunnel.js';

if (Number(process.versions.node.split('.')[0]) < 20) { console.error(`\nNode.jsが古すぎます(今は ${process.version})。https://nodejs.org/ja から新しい版(LTS)を入れてください。\n`); process.exit(1); }
const want = Number(process.env.PORT) || 3000;
const online = process.argv.includes('--online'); // start-online.bat から: 家の外からもつなげる
const quietOpen = process.argv.includes('--no-open') || process.env.NO_OPEN;

function openBrowser(url) {
  if (quietOpen) return;
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { const p = spawn(cmd, args, { stdio: 'ignore', detached: true, windowsVerbatimArguments: true }); p.on('error', () => {}); p.unref(); } catch { /* 開けなくても、表示したURLから遊べる */ }
}
const running = await new Promise((ok) => { // 二重に起動した時は、動いている方を開く
  const q = http.get({ host: '127.0.0.1', port: want, path: '/api/info', timeout: 800 }, (r) => { let t = ''; r.on('data', (d) => (t += d)); r.on('end', () => { try { const i = JSON.parse(t); ok(i.game === 'yoake-kikan' && i); } catch { ok(false); } }); });
  q.on('error', () => ok(false)); q.on('timeout', () => { q.destroy(); ok(false); });
});
if (running && online && !running.public) { console.log('\nよあけ機関は、家の中だけの設定でもう動いています。\n先に動いている黒い画面を閉じてから、もう一度 start-online.bat を開いてください。\n'); setTimeout(() => process.exit(0), 300); } else if (running) { console.log(`\nよあけ機関はもう動いています。ブラウザで http://localhost:${want} を開きます。\n`); openBrowser(`http://localhost:${want}`); setTimeout(() => process.exit(0), 1500); } else {
  let srv;
  try { srv = await startServer({ port: want, tries: 20 }); } catch (e) { console.error('\n起動できませんでした:', e.message, '\n'); process.exit(1); }
  const u = lanUrls(srv.port), main = u.filter((x) => x.score < 10);
  const line = '='.repeat(58);
  console.log(`\n${line}\n  よあけいかだ(よあけ機関)  起動しました\n${line}\n`);
  console.log(`  このPCで遊ぶ    : http://localhost:${srv.port}`);
  if (u.length) { console.log(`  スマホで遊ぶ    : ${(main[0] || u[0]).url}   (PCと同じWi-Fiにつないで開く)`); for (const x of (main.length ? main : u).slice(1)) console.log(`    開けない時はこちら: ${x.url}`); } else console.log('  スマホで遊ぶ    : ネットワークにつながっていないため、使えません');
  console.log('\n  終わる時        : この画面で Ctrl+C を押すか、画面を閉じる(自動で保存されます)');
  console.log(`\n${line}\n`);
  openBrowser(`http://localhost:${srv.port}`);
  let ending = false, tunnel = null;
  if (online) (async () => {
    console.log('  外からつなぐ準備をしています…');
    const cmd = await findTool((t) => console.log(t)); if (ending) return;
    tunnel = openTunnel({
      cmd, port: srv.port,
      onUrl(url) { srv.setPublic(url); console.log(`\n${line}\n  外からもつながります\n${line}\n\n  友達に送るURL   : ${url}\n\n  ゲームの「招待」を押すと、部屋に直接入れるURLとQRコードが出ます。\n  ・URLを知っている人は、だれでもこのページを開けます。友達だけに送り、SNSなどに載せないでください\n  ・URLは起動するたびに変わります。次に遊ぶ時は、新しいURLを送ってください\n  ・この黒い画面を閉じると、外からはつながらなくなります\n\n${line}\n`); },
      onDown() { srv.setPublic(null); console.log('\n  外からの接続が切れました。つなぎ直しています(URLが変わります)…'); },
      onError(t) { console.log(`\n  ${t}\n  その間も、同じWi-Fiの中では遊べます。`); },
    });
  })().catch((e) => console.log(`\n  外からつなげませんでした: ${e.message}\n  同じWi-Fiの中では遊べます。もう一度試す時は、この画面を閉じて start-online.bat を開いてください。\n`));
  const end = async () => { if (ending) return; ending = true; tunnel?.stop(); srv.saveAll(); console.log('\n保存して終了しました。また次の夜に。'); await srv.close(); process.exit(0); };
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(s, end);
  process.on('uncaughtException', (e) => { console.error('[エラー]', e); try { srv.saveAll(); } catch { /* 保存も失敗 */ } });
}
