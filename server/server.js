// 部屋の管理・通信・自動保存
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room, cleanName } from './engine.js';
import { Raft } from './raft.js';
import { Store } from './store.js';
import { Big } from '../shared/big.js';
import { MAX_PLAYERS } from '../shared/data.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TICK = 200, SEND = 400, SAVE = 10000, DORMANT = 24 * 3600e3;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const ALPHA = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const WORDS = ['ほたる', 'ふくろう', 'ランタン', 'みかづき', 'はぐるま', 'こおろぎ', 'ながれぼし', 'まよなか', 'ともしび', 'こうもり', 'ゆきあかり', 'よぞら', 'かがりび', 'ひのでまえ'];

const code12 = () => Array.from({ length: 12 }, () => ALPHA[crypto.randomInt(ALPHA.length)]).join('');
export const normToken = (v) => (typeof v === 'string' ? v.normalize('NFKC').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0') : '').slice(0, 20);
// 合言葉のゆれ(全角・半角、カタカナ・ひらがな、大文字・小文字、空白、ハイフン)をそろえる
export const normCode = (v) => (typeof v !== 'string' ? '' : v.normalize('NFKC').toLowerCase().replace(/[\p{C}\s\-‐‑–—−]/gu, '').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)));

export function lanUrls(port) {
  const list = [];
  for (const [name, as] of Object.entries(os.networkInterfaces())) for (const a of as || []) {
    if (a.family !== 'IPv4' && a.family !== 4) continue;
    if (a.internal || a.address.startsWith('169.254.')) continue;
    const virtual = /vethernet|virtual|vmware|vbox|docker|wsl|hyper-v|tailscale|zerotier|vpn|tun|tap|^br-/i.test(name);
    const score = (virtual ? 10 : 0) + (a.address.startsWith('192.168.') ? 0 : a.address.startsWith('10.') ? 1 : 2);
    list.push({ url: `http://${a.address}:${port}`, name, score });
  }
  return list.sort((a, b) => a.score - b.score);
}

// 家の外から(トンネル経由で)来た接続か。同じPCのcloudflaredが付ける印を見る。ほかから付けられた印は信じない
const local = (q) => /^(::1|127\.|::ffff:127\.)/.test(q.socket.remoteAddress || '');
export const outside = (q) => local(q) && typeof q.headers['cf-connecting-ip'] === 'string';

const short = (b) => { b = Big.of(b); return b.m === 0 ? '0' : Math.round(b.m * 1e6) / 1e6 + 'e' + b.e; };
const HIDE = new Set(['seed', 'id', 'v', 'last', 'made', 'voteQ', 'voteN', 'evN', 'players', 'createdAt', 'nextEvent', 'lastEvent', 'lastQ', 'expN', 'nextSky', 'lastSky', 'evBag', 'evType', 'talkLog', 'chatN', 'handAt', 'playAt', 'going']);
export function viewOf(R) { // 全員に送る内容。引き継ぎコードなどの秘密は含めない
  if (R.view) return R.view();
  const s = R.s, d = {};
  for (const k in s) if (!HIDE.has(k)) d[k] = s[k];
  d.time = Math.floor(s.time);
  d.exp = { offers: s.exp.offers, active: s.exp.active.map(({ letter, ...x }) => (void letter, x)) };
  if (s.event?.secret) { const { secret, ...e } = s.event; void secret; d.event = e; } // 圧力弁が破裂する所は、だれにも教えない
  d.players = {};
  for (const p of Object.values(s.players)) if (!p.gone) d.players[p.id] = { id: p.id, name: p.name, hue: p.hue, role: p.role, roleAt: p.roleAt, lv: p.lv, xp: p.xp, perks: p.perks, offer: p.offer, skillAt: p.skillAt, hot: Math.round((p.hot || 0) * 50) / 50, online: p.online, idle: p.online && !R.isActive(p, s.last), run: p.run, fish: p.fish ? { n: p.fish.n, bite: !!p.fish.id, big: !!p.fish.big, help: Object.keys(p.fish.help).length } : null, saw: p.saw || {} };
  const rt = R.rt;
  const m = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, short(v)]));
  d.rt = { rate: m(rt.rate), taps: m(rt.taps), each: m(rt.each), cost: rt.cost, pour: rt.pour, crit: rt.crit, humans: R.crewNow.humans, robots: R.crewNow.robotRoles };
  return d;
}

export async function startServer({ port = 3000, dataDir = process.env.YOAKE_DATA || path.join(ROOT, 'data'), host = '::', quiet = false, clock = Date.now, tries = 1 } = {}) {
  const log = (...a) => { if (!quiet) console.log(...a); };
  const store = new Store(dataDir);
  const rooms = new Map(), codes = new Map(), tokens = new Map(); // rooms: id → {R, conns:Set, cache, seq, savedAt}
  const add = (R) => {
    const h = { R, conns: new Set(), cache: {}, seq: 0, savedAt: clock(), changed: false };
    rooms.set(R.s.id, h); codes.set(normCode(R.s.code), h); codes.set(normCode(R.s.inv), h);
    for (const p of Object.values(R.s.players)) tokens.set(p.token, { h, pid: p.id });
    return h;
  };
  for (const R of store.loadAll((t) => { const s = JSON.parse(t); return s.kind === 'raft' ? Raft.load(s) : Room.load(s); })) add(R);
  if (rooms.size) log(`保存データを読み込みました(部屋 ${rooms.size})`);
  const save = (h) => { try { store.save(h.R.s.id, h.R.save()); h.savedAt = clock(); h.changed = false; } catch (e) { console.error('[保存] 失敗しました。10秒後にもう一度試します:', e.message); h.savedAt = clock(); } };

  let publicUrl = null; // 外からつなぐURL(start-online.bat の時だけ)

  // ---- 画面のファイル ----
  const pub = fs.existsSync(path.join(ROOT, 'dist', 'index.html')) ? path.join(ROOT, 'dist') : null;
  const files = new Map();
  const walk = (dir, base) => { for (const n of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, n.name); if (n.isDirectory()) walk(f, base + n.name + '/'); else { const body = fs.readFileSync(f); files.set('/' + base + n.name, { body, type: MIME[path.extname(n.name)] || 'application/octet-stream', tag: '"' + crypto.createHash('sha1').update(body).digest('base64url') + '"' }); } } };
  if (pub) walk(pub, ''); else { walk(path.join(ROOT, 'public'), ''); walk(path.join(ROOT, 'shared'), 'shared/'); }
  if (files.has('/index.html')) files.set('/', files.get('/index.html'));
  const server = http.createServer((q, r) => {
    let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400).end(); return; }
    if (q.method !== 'GET' && q.method !== 'HEAD') { r.writeHead(405).end(); return; }
    if (p === '/api/info') { r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ game: 'yoake-kikan', public: publicUrl, outside: outside(q), urls: outside(q) ? [] : lanUrls(server.address().port).filter((u) => u.score < 10).map((u) => u.url) })); return; }
    const f = files.get(p);
    if (!f) { r.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('ページがありません'); return; }
    const h = { 'content-type': f.type, etag: f.tag, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:" };
    if (q.headers['if-none-match'] === f.tag) { r.writeHead(304, h).end(); return; }
    r.writeHead(200, h).end(q.method === 'HEAD' ? undefined : f.body);
  });

  // ---- 通信 ----
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096, verifyClient: ({ origin, req }) => { if (!origin) return true; try { return new URL(origin).host === req.headers.host; } catch { return false; } } });
  wss.on('error', () => {});
  let closed = false;
  const send = (c, o) => { if (c.readyState === 1) c.send(typeof o === 'string' ? o : JSON.stringify(o)); };
  const fail = (c, code, msg) => send(c, { t: 'err', code, msg });
  const fails = new Map(); // 接続元ごとの、合言葉・引き継ぎコードの間違い回数(総当たり対策)
  const over = (k, n) => { const f = fails.get(k); return f && f.n >= n && clock() - f.t < 60000; };
  const tooMany = (ip) => over(ip, 15) || (ip.startsWith('外') && over('外', 60)); // 外からは、全体の回数も見る
  const miss = (ip) => { if (ip.startsWith('外') && ip !== '外') miss('外'); const f = fails.get(ip), t = clock(); if (!f || t - f.t > 60000) fails.set(ip, { n: 1, t }); else f.n++; if (fails.size > 5000) fails.clear(); };

  function soon(h) { // 買い物などの結果は、次の定期送信を待たずに送る(連打でも毎秒12回まで)
    if (h.soon) return;
    h.soon = setTimeout(() => { h.soon = null; if (h.conns.size && !closed) flush(h); }, Math.max(20, 80 - (clock() - (h.sentAt || 0))));
  }
  function flush(h) { // 変わった項目だけを、全員に同じ内容で送る
    const v = viewOf(h.R), d = [], fx = h.R.fx; h.R.fx = [];
    for (const k in v) { const t = JSON.stringify(v[k]); if (h.cache[k] !== t) { h.cache[k] = t; d.push(`${JSON.stringify(k)}:${t}`); } }
    if (!h.conns.size) return;
    h.seq++; h.sentAt = clock();
    const head = `{"t":"s","q":${h.seq},"now":${h.R.s.last},"d":{${d.join(',')}}`;
    for (const c of h.conns) { const mine = fx.filter((f) => !f.to || f.to === c.pid); send(c, head + (mine.length ? `,"fx":${JSON.stringify(mine)}` : '') + '}'); }
  }
  function attach(c, h, pid) {
    detach(c);
    const R = h.R, now = clock();
    R.tick(now); flush(h);
    c.h = h; c.pid = pid;
    R.s.players[pid].guide = true; R.setOnline(pid, true, now); R.refresh(now); // guide=初めての物に説明を出す(画面で遊ぶ人だけ)
    const fx = R.fx.filter((f) => f.to === pid); R.fx = R.fx.filter((f) => f.to !== pid);
    flush(h);
    send(c, `{"t":"full","q":${h.seq},"now":${now},"pid":${JSON.stringify(pid)},"token":${JSON.stringify(R.s.players[pid].token)},"d":{${Object.entries(h.cache).map(([k, t]) => `${JSON.stringify(k)}:${t}`).join(',')}},"fx":${JSON.stringify(fx)}}`);
    h.conns.add(c); // 全体を受け取ってから、差分の配信に加わる
    save(h);
  }
  function detach(c) {
    const h = c.h; if (!h) return; c.h = null; h.conns.delete(c);
    if (![...h.conns].some((o) => o.pid === c.pid)) { const now = clock(); h.R.tick(now); h.R.setOnline(c.pid, false, now); h.R.refresh(now); }
    if (!h.conns.size) save(h);
  }
  function seat(h, now) { // 席が空いているか。24時間以上来ていない人の席は空ける
    const R = h.R; let m = R.members();
    if (m.length >= MAX_PLAYERS) for (const p of m) if (!p.online && now - p.seen > DORMANT) p.gone = true;
    m = R.members(); return m.length < MAX_PLAYERS;
  }
  const enter = {
    create(c, m, now) {
      if (c.out) return fail(c, 'outside', '部屋を作れるのは、サーバーを動かしている家の人だけです。招待リンクか合言葉で入ってください');
      const name = cleanName(m.name); if (!name) return fail(c, 'name', '名前を入れてください');
      let code = m.code ? String(m.code).normalize('NFKC').trim() : '';
      if (code) {
        const n = [...normCode(code)].length;
        if (n < 2 || n > 16) return fail(c, 'code', '合言葉は2〜16文字にしてください');
        if (codes.has(normCode(code))) return fail(c, 'taken', 'その合言葉はもう使われています。別の言葉にしてください');
      } else do code = WORDS[crypto.randomInt(WORDS.length)] + '-' + crypto.randomInt(100, 1000); while (codes.has(normCode(code)));
      if (rooms.size >= 500) return fail(c, 'many', '部屋が多すぎます');
      const h = add(newRoom(code, now, m.len === 'long' ? 'long' : 'short', m.game));
      join(c, h, name, now);
    },
    join(c, m, now) {
      const name = cleanName(m.name); if (!name) return fail(c, 'name', '名前を入れてください');
      if (tooMany(c.ip)) return fail(c, 'slow', '間違いが続いたため、1分ほど待ってください');
      const h = codes.get(normCode(m.code)); if (!h) { miss(c.ip); return fail(c, 'noroom', 'その合言葉の部屋は見つかりません'); }
      h.R.tick(now);
      // 外からつなぐURLは毎回変わり、ブラウザの記録が使えない。同じ名前の席があれば、本人かどうかを聞いて席に戻す
      const was = h.R.members().find((p) => !p.online && p.name === name);
      if (was && m.same === true) return attach(c, h, was.id);
      if (was && m.same !== false) return fail(c, 'same', `「${name}」さんの席があります`);
      if (!seat(h, now)) return fail(c, 'full', 'この部屋は満員です(9人まで)');
      join(c, h, name, now);
    },
    resume(c, m, now) {
      if (tooMany(c.ip)) return fail(c, 'slow', '間違いが続いたため、1分ほど待ってください');
      const e = tokens.get(normToken(m.token)); if (!e) { miss(c.ip); return fail(c, 'notoken', '引き継ぎコードが見つかりません'); }
      const p = e.h.R.s.players[e.pid];
      if (p.gone) { if (m.auto) return fail(c, 'left', '部屋から退室しています'); if (!seat(e.h, now)) return fail(c, 'full', 'この部屋は満員です(9人まで)'); p.gone = false; }
      attach(c, e.h, e.pid);
    },
  };
  function newRoom(code, now, len, game) {
    const R = (game === 'raft' ? Raft : Room).create(crypto.randomBytes(8).toString('hex'), code, now, crypto.randomInt(1, 2 ** 31), len);
    do R.s.inv = Array.from({ length: 6 }, () => ALPHA[crypto.randomInt(ALPHA.length)]).join(''); while (codes.has(normCode(R.s.inv))); // 招待用の短い記号(QRコードに入れる)
    return R;
  }
  function join(c, h, name, now) {
    let token; do token = code12(); while (tokens.has(token));
    const pid = crypto.randomBytes(5).toString('hex');
    h.R.addPlayer(pid, token, name, now); tokens.set(token, { h, pid });
    attach(c, h, pid);
  }

  wss.on('connection', (c, q) => {
    c.out = outside(q); if (c.out && [...wss.clients].filter((o) => o.out).length > 60) { c.close(1013); return; }
    c.ip = c.out ? '外' + q.headers['cf-connecting-ip'].slice(0, 45) : q.socket.remoteAddress || '?'; c.alive = true; c.quota = 60; c.at = clock();
    c.on('error', () => {});
    c.on('pong', () => { c.alive = true; });
    c.on('close', () => detach(c));
    c.on('message', (data, bin) => {
      const now = clock();
      c.alive = true;
      c.quota = Math.min(60, c.quota + ((now - c.at) / 1000) * 40); c.at = now;
      if (c.quota < 1) return; c.quota--;
      let m; try { m = bin ? null : JSON.parse(data); } catch { m = null; }
      if (!m || typeof m !== 'object' || Array.isArray(m)) return fail(c, 'bad', '不正な通信です');
      try {
        if (m.t === 'ping') return send(c, { t: 'pong', c: Number.isFinite(m.c) ? m.c : 0, now });
        if (Object.hasOwn(enter, m.t)) return enter[m.t](c, m, now);
        if (!c.h) return fail(c, 'nojoin', '先に部屋へ入ってください');
        if (m.t === 'leave') {
          const h = c.h, pid = c.pid, p = h.R.s.players[pid];
          h.R.log(`${p.name}が席を立った`);
          for (const o of [...h.conns]) if (o.pid === pid) { detach(o); send(o, { t: 'left' }); }
          p.gone = true; h.R.refresh(now); save(h); return;
        }
        if (m.t === 'a') {
          const h = c.h; h.R.tick(now);
          const r = h.R.act(c.pid, m, now); h.changed = true;
          if (r.ok && m.a !== 'tap' && m.a !== 'here' && m.a !== 'cool' && (m.a !== 'pull' || h.R.fx.length)) soon(h);
          if (!r.ok) send(c, { t: 'no', a: typeof m.a === 'string' ? m.a.slice(0, 20) : '', err: r.err });
          return;
        }
        fail(c, 'bad', '知らない命令です');
      } catch (e) { console.error('[通信] 処理に失敗:', e); fail(c, 'server', 'サーバーで問題が起きました'); }
    });
  });

  const timers = [
    setInterval(() => { const now = clock(); for (const h of rooms.values()) if (h.conns.size) try { h.R.tick(now); } catch (e) { console.error('[進行] エラー:', e); } }, TICK),
    setInterval(() => { for (const h of rooms.values()) if (h.conns.size) try { flush(h); } catch (e) { console.error('[送信] エラー:', e); } }, SEND),
    setInterval(() => { for (const h of rooms.values()) if (h.conns.size && clock() - h.savedAt >= SAVE) save(h); }, 1000),
    setInterval(() => { for (const c of wss.clients) { if (!c.alive) { c.terminate(); continue; } c.alive = false; c.ping(); } }, 10000),
  ];
  await new Promise((ok, ng) => {
    let left = tries;
    // '::' はIPv4とIPv6の両方で待つ(Windowsの localhost はIPv6を先に試すため、片方だけだと表示が約2秒遅れる)。IPv6が使えないPCではIPv4だけにする
    server.on('error', (e) => { if (host === '::' && ['EAFNOSUPPORT', 'EADDRNOTAVAIL', 'EINVAL'].includes(e.code)) { host = '0.0.0.0'; server.listen(port, host); } else if (e.code === 'EADDRINUSE' && --left > 0) server.listen(++port, host); else ng(e); });
    server.on('listening', ok);
    server.listen(port, host);
  });
  const saveAll = () => { const now = clock(); for (const h of rooms.values()) { if (h.conns.size) h.R.tick(now); if (h.conns.size || h.changed) save(h); } };
  return {
    port: server.address().port, rooms, codes, tokens, store, saveAll, setPublic(u) { publicUrl = u; },
    async close({ crash = false } = {}) { // crash: 保存せずに落ちた場合のテスト用
      if (closed) return; closed = true;
      timers.forEach(clearInterval);
      if (!crash) saveAll();
      for (const c of wss.clients) { c.h = null; c.terminate(); }
      wss.close(); server.closeAllConnections?.();
      await new Promise((r) => server.close(r));
    },
  };
}
