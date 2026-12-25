// サーバーとの通信。切れたら自動でつなぎ直し、画面に戻った時もすぐ確かめる
import { B } from '/shared/big.js';

const KEY = 'yoake.session';
const RES3 = ['ore', 'parts', 'know'];
export const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* 保存できない設定でも遊べる */ } },
};
export const net = {
  s: null, pid: null, token: null, q: 0, online: false, offset: 0, rtt: 60, on: {}, ws: null,
  tries: 0, timer: null, lastMsg: 0, first: null, closedByUs: false, got: 0,
  session: () => store.get(KEY),
  now() { return Date.now() + this.offset; }, // サーバーの時計
  me() { return this.s?.players[this.pid]; },
};
const fire = (k, ...a) => net.on[k]?.(...a);
const url = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;

export function enter(msg) { net.first = net.asked = msg; net.tries = 0; connect(); } // 部屋に入る(作る・参加・引き継ぎ)
function connect() {
  clearTimeout(net.timer);
  if (net.ws) { net.ws.onclose = net.ws.onmessage = net.ws.onerror = null; try { net.ws.close(); } catch { /* もう閉じている */ } }
  let ws; try { ws = new WebSocket(url()); } catch { return retry(); }
  net.ws = ws; net.lastMsg = Date.now();
  ws.onopen = () => {
    const m = net.token ? { t: 'resume', token: net.token, auto: true } : net.first;
    if (m) ws.send(JSON.stringify(m)); ping();
  };
  ws.onmessage = (e) => { net.lastMsg = Date.now(); let m; try { m = JSON.parse(e.data); } catch { return; } handle(m); };
  ws.onclose = () => { lost(); retry(); };
  ws.onerror = () => {};
}
function lost() { if (net.online) { net.online = false; fire('status', false); } }
function retry() {
  if (!net.token && !net.first) return;
  if (!net.token && net.tries >= 3) { net.first = null; fire('error', 'net', 'サーバーにつながりません。PC側の黒い画面が開いているか確かめてください'); return; }
  clearTimeout(net.timer); net.timer = setTimeout(connect, Math.min(5000, 500 * Math.pow(1.6, net.tries++)));
}
function revive(d) {
  for (const k of ['res', 'poured']) if (d[k]) for (const r of RES3) d[k][r] = B(d[k][r]);
  if (d.rt) for (const k of ['rate', 'taps', 'each']) for (const r in d.rt[k]) d.rt[k][r] = B(d.rt[k][r]);
  return d;
}
function handle(m) {
  if (m.t === 'full') {
    net.s = revive(m.d); net.q = m.q; net.pid = m.pid; net.token = m.token; net.first = null; net.tries = 0; net.online = true; net.got = performance.now();
    net.offset = m.now - Date.now();
    store.set(KEY, { token: m.token, code: net.s.code, name: net.s.players[m.pid].name });
    fire('full', m.fx || []); fire('status', true);
  } else if (m.t === 's') {
    if (!net.s) return;
    if (m.q !== net.q + 1) { connect(); return; } // 抜けがあれば最初からもらい直す
    net.q = m.q; Object.assign(net.s, revive(m.d)); net.got = performance.now();
    fire('state', Object.keys(m.d), m.fx || []);
  } else if (m.t === 'pong') {
    const rtt = Date.now() - m.c; if (rtt >= 0 && rtt < 5000) { net.rtt = net.rtt * 0.6 + rtt * 0.4; const off = m.now + rtt / 2 - Date.now(); net.offset = Math.abs(off - net.offset) > 1500 ? off : net.offset * 0.6 + off * 0.4; }
  } else if (m.t === 'no') fire('no', m.a, m.err);
  else if (m.t === 'left') leave();
  else if (m.t === 'err') {
    if (['left', 'notoken'].includes(m.code) && net.token) { const was = net.token; leave(); if (m.code === 'left') store.set('yoake.last', was); }
    if (!net.online) net.first = null;
    fire('error', m.code, m.msg);
  }
}
export function leave() { store.set(KEY, null); net.token = null; net.first = null; net.s = null; net.online = false; clearTimeout(net.timer); if (net.ws) { net.ws.onclose = null; net.ws.close(); net.ws = null; } fire('left'); }
export function send(o) { if (net.online && net.ws?.readyState === 1) { net.ws.send(JSON.stringify(o)); return true; } return false; }
export const act = (a, d = {}) => send({ t: 'a', a, ...d });
function ping() { if (net.ws?.readyState === 1) net.ws.send(JSON.stringify({ t: 'ping', c: Date.now() })); }
setInterval(() => {
  if (document.visibilityState !== 'visible') return;
  ping();
  if (net.ws && (net.token || net.first) && Date.now() - net.lastMsg > 9000) { lost(); connect(); } // 固まった通信は捨てる
}, 3000);
function wake() {
  if (document.visibilityState !== 'visible' || !net.token) return;
  if (!net.ws || net.ws.readyState > 1) { net.tries = 0; connect(); return; }
  const t = Date.now(); ping(); // 返事が1.5秒ない時はつなぎ直す
  setTimeout(() => { if (net.token && net.lastMsg < t) { lost(); net.tries = 0; connect(); } }, 1500);
}
document.addEventListener('visibilitychange', wake); addEventListener('pageshow', wake); addEventListener('online', wake); addEventListener('focus', wake);
